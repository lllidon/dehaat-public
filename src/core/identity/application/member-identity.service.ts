import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { HydratedDocument, Model, Types } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { AUTH_SESSION_TTL_SECONDS } from '../session-policy';
import { MemberAccountRecord, MemberAuthorizationCodeRecord, MemberPhoneOtpRecord } from '../infrastructure/persistence/member-identity.schema';

interface OidcClientConfig { clientId: string; audience: string; redirectUris: string[]; scopes: string[]; }
export interface MemberPrincipal { sub: string; clientId: string; audience: string; scope: string[]; name?: string; email?: string; phone?: string; tokenVersion: number; }

@Injectable()
export class MemberIdentityService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectModel(MemberAccountRecord.name) private readonly members: Model<MemberAccountRecord>,
    @InjectModel(MemberAuthorizationCodeRecord.name) private readonly codes: Model<MemberAuthorizationCodeRecord>,
    @InjectModel(MemberPhoneOtpRecord.name) private readonly phoneOtps: Model<MemberPhoneOtpRecord>,
  ) {}

  private clients(): OidcClientConfig[] {
    const raw = this.config.get<string>('CORE_OIDC_CLIENTS', '[]');
    try {
      const clients = JSON.parse(raw) as OidcClientConfig[];
      if (!Array.isArray(clients)) throw new Error();
      return clients;
    } catch { throw new ServiceUnavailableException('CORE_OIDC_CLIENTS configuration is invalid.'); }
  }

  private client(clientId: string, redirectUri: string): OidcClientConfig {
    const client = this.clients().find(item => item.clientId === clientId);
    if (!client || !Array.isArray(client.redirectUris) || !client.redirectUris.includes(redirectUri) ||
        !/^dehaat-(business|service)-api$/.test(client.audience)) {
      throw new UnauthorizedException('OAuth client or redirect URI is not registered.');
    }
    return client;
  }

  private sha256(value: string): string { return createHash('sha256').update(value, 'utf8').digest('base64url'); }
  private hashCode(value: string): string { return createHash('sha256').update(value, 'utf8').digest('hex'); }
  private hashPhoneOtp(phone: string, purpose: 'register' | 'login', code: string): string {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET')).update(phone + ':' + purpose + ':' + code, 'utf8').digest('hex');
  }

  normalizeIranianPhone(value: string): string {
    if (typeof value !== 'string') throw new BadRequestException('شماره موبایل الزامی است.');
    const digits = value.trim()
      .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
      .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
    let phone = digits.replace(/[\s().-]/g, '').replace(/^00/, '+');
    if (/^09\d{9}$/.test(phone)) phone = '+98' + phone.slice(1);
    else if (/^98\d{10}$/.test(phone)) phone = '+' + phone;
    else if (/^9\d{9}$/.test(phone)) phone = '+98' + phone;
    if (!/^\+989\d{9}$/.test(phone)) throw new BadRequestException('شماره موبایل معتبر ایران را وارد کنید.');
    return phone;
  }

  private memberIdentifierQuery(identifierInput: string): Record<string, any> {
    const raw = identifierInput.trim();
    if (/^[+0-9۰-۹٠-٩\s().-]+$/.test(raw)) {
      try {
        const phone = this.normalizeIranianPhone(raw);
        return { $or: [{ phone }, { phone: raw }] };
      } catch {
        return { $or: [{ email: raw.toLowerCase() }, { username: raw.toLowerCase() }] };
      }
    }
    const identifier = raw.toLowerCase();
    return { $or: [{ email: identifier }, { username: identifier }] };
  }

  async requestPhoneOtp(phoneInput: string, purpose: 'register' | 'login') {
    const nodeEnv = this.config.get<string>('NODE_ENV', 'development');
    const mode = this.config.get<string>('MEMBER_OTP_MODE', 'development');
    if (nodeEnv === 'production' || mode !== 'development') {
      throw new ServiceUnavailableException('درگاه پیامک هنوز به هویت مرکزی متصل نشده است.');
    }
    const phone = this.normalizeIranianPhone(phoneInput);
    if (purpose === 'register' && await this.members.exists({ phone })) {
      throw new ConflictException('این شماره قبلاً حساب کاربری دارد؛ از بخش ورود استفاده کنید.');
    }
    const now = new Date();
    const cooldownMs = 60_000;
    const recent = await this.phoneOtps.findOne({
      phone, purpose, consumedAt: null, expiresAt: { $gt: now }, createdAt: { $gt: new Date(now.getTime() - cooldownMs) },
    }).sort({ createdAt: -1 }).exec();
    const developmentCode = this.config.get<string>('MEMBER_OTP_DEVELOPMENT_CODE', '123456');
    if (!/^\d{6}$/.test(developmentCode)) {
      throw new ServiceUnavailableException('کد آزمایشی OTP باید دقیقاً شش رقم باشد.');
    }
    const autoFill = this.config.get<string>('MEMBER_OTP_AUTOFILL', 'false') === 'true';
    if (recent) {
      return {
        phone,
        expiresIn: Math.max(0, Math.ceil((recent.expiresAt.getTime() - now.getTime()) / 1000)),
        resendAfter: Math.max(1, Math.ceil((recent.createdAt.getTime() + cooldownMs - now.getTime()) / 1000)),
        message: 'کد تأیید برای این شماره آماده است.',
        ...(autoFill ? { debugCode: developmentCode } : {}),
      };
    }
    await this.phoneOtps.create({
      phone, purpose, codeHash: this.hashPhoneOtp(phone, purpose, developmentCode),
      expiresAt: new Date(now.getTime() + 5 * 60_000), consumedAt: null, attempts: 0,
    });
    return {
      phone, expiresIn: 300, resendAfter: 60,
      message: 'کد تأیید با موفقیت آماده شد.',
      ...(autoFill ? { debugCode: developmentCode } : {}),
    };
  }

  async verifyPhoneOtp(phoneInput: string, codeInput: string, purpose: 'register' | 'login'): Promise<string> {
    const phone = this.normalizeIranianPhone(phoneInput);
    const code = typeof codeInput === 'string' ? codeInput.trim() : '';
    if (!/^\d{6}$/.test(code)) throw new BadRequestException('کد تأیید باید شش رقم باشد.');
    const now = new Date();
    const record = await this.phoneOtps.findOne({
      phone, purpose, expiresAt: { $gt: now }, consumedAt: null,
    }).sort({ createdAt: -1 }).select('+codeHash').exec();
    if (!record || record.attempts >= 5) throw new UnauthorizedException('کد تأیید معتبر نیست یا منقضی شده است.');
    if (record.codeHash !== this.hashPhoneOtp(phone, purpose, code)) {
      await this.phoneOtps.updateOne({ _id: record._id, consumedAt: null }, { $inc: { attempts: 1 } }).exec();
      throw new UnauthorizedException('کد تأیید صحیح نیست.');
    }
    const consumed = await this.phoneOtps.findOneAndUpdate({
      _id: record._id, consumedAt: null, expiresAt: { $gt: now }, attempts: { $lt: 5 },
    }, { $set: { consumedAt: now }, $inc: { attempts: 1 } }, { returnDocument: 'after' }).exec();
    if (!consumed) throw new UnauthorizedException('کد تأیید قبلاً استفاده شده یا منقضی شده است.');
    if (purpose === 'register' && await this.members.exists({ phone })) {
      throw new ConflictException('این شماره قبلاً ثبت‌نام کرده است؛ وارد حساب خود شوید.');
    }
    if (purpose === 'login' && !await this.members.exists({ phone, status: 'active' })) {
      throw new UnauthorizedException('برای این شماره حساب فعالی پیدا نشد.');
    }
    return phone;
  }

  async createCustomerMemberAccount(input: { name: string; phone: string; email?: string; password: string }) {
    const phone = this.normalizeIranianPhone(input.phone);
    if (await this.members.exists({ $or: [
      { phone },
      ...(input.email ? [{ email: input.email.trim().toLowerCase() }] : []),
    ] })) throw new ConflictException('این شماره موبایل یا ایمیل قبلاً در دهات ثبت شده است.');
    const passwordHash = await bcrypt.hash(input.password, 12);
    try {
      const member = await this.members.create({
        name: input.name.trim(), phone,
        ...(input.email?.trim() ? { email: input.email.trim().toLowerCase() } : {}),
        passwordHash, status: 'active', phoneVerifiedAt: new Date(), customerId: null, createdBy: null,
      });
      return { id: String(member._id), name: member.name, email: member.email, phone: member.phone };
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && (error as {code?:number}).code === 11000) {
        throw new ConflictException('این شماره موبایل یا ایمیل قبلاً در دهات ثبت شده است.');
      }
      throw error;
    }
  }

  async linkCustomerProfile(memberId: string, customerId: string) {
    if (!Types.ObjectId.isValid(memberId) || !Types.ObjectId.isValid(customerId)) {
      throw new BadRequestException('شناسه حساب یا پروفایل مشتری معتبر نیست.');
    }
    const member = await this.members.findByIdAndUpdate(
      memberId, { $set: { customerId: new Types.ObjectId(customerId) } }, { returnDocument: 'after', runValidators: true },
    ).select('_id name email phone customerId').lean().exec();
    if (!member) throw new NotFoundException('حساب عضو پیدا نشد.');
    return {
      id: String(member._id), name: member.name, email: member.email, phone: member.phone,
      customerId: member.customerId ? String(member.customerId) : null,
    };
  }

  async updateCustomerMemberProfile(memberId: string, input: { name: string; email?: string | null }) {
    if (!Types.ObjectId.isValid(memberId)) throw new UnauthorizedException('حساب کاربری معتبر نیست.');
    const email = input.email?.trim().toLowerCase() || undefined;
    if (email && await this.members.exists({ email, _id: { $ne: new Types.ObjectId(memberId) } })) {
      throw new ConflictException('این ایمیل قبلاً برای حساب دیگری ثبت شده است.');
    }
    try {
      const member = await this.members.findOneAndUpdate(
        { _id: memberId, status: 'active' },
        {
          $set: { name: input.name.trim(), ...(email ? { email } : {}) },
          ...(!email ? { $unset: { email: 1 } } : {}),
        },
        { returnDocument: 'after', runValidators: true },
      ).select('_id name email phone customerId').lean().exec();
      if (!member) throw new UnauthorizedException('حساب کاربری فعال نیست.');
      return {
        id: String(member._id), name: member.name, email: member.email ?? null,
        phone: member.phone, customerId: member.customerId ? String(member.customerId) : null,
      };
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code?: number }).code === 11000) {
        throw new ConflictException('این ایمیل قبلاً برای حساب دیگری ثبت شده است.');
      }
      throw error;
    }
  }

  async deleteUnlinkedMemberAccount(memberId: string) {
    if (!Types.ObjectId.isValid(memberId)) return;
    await this.members.deleteOne({
      _id: memberId, $or: [{ customerId: null }, { customerId: { $exists: false } }],
    }).exec();
  }


  async login(input: { identifier: string; password: string; clientId: string; redirectUri: string; codeChallenge: string; state: string; scope?: string }) {
    const client = this.client(input.clientId, input.redirectUri);
    const identifier = input.identifier.trim().toLowerCase();
    const user = await this.members.findOne(this.memberIdentifierQuery(input.identifier))
      .select('+passwordHash').exec();
    const passwordValid = user?.passwordHash ? await bcrypt.compare(input.password, user.passwordHash) : false;
    if (!user || user.status !== 'active' || !passwordValid) throw new UnauthorizedException('نام کاربری یا رمز عبور صحیح نیست یا حساب فعال نیست.');
    const requestedScopes = (input.scope ?? 'openid profile organizations capabilities').split(/\s+/).filter(Boolean);
    const scope = [...new Set(requestedScopes.filter(item => client.scopes.includes(item)))];
    if (!scope.includes('openid')) throw new UnauthorizedException('The openid scope is required.');
    const code = randomBytes(32).toString('base64url');
    await this.codes.create({
      codeHash: this.hashCode(code), clientId: client.clientId, audience: client.audience,
      redirectUri: input.redirectUri, codeChallenge: input.codeChallenge,
      memberId: user._id, scope: scope.join(' '), expiresAt: new Date(Date.now() + 90_000), consumedAt: null,
    });
    user.lastLoginAt = new Date();
    await user.save();
    return { code, state: input.state, expiresIn: 90 };
  }

  private async issueBrowserSession(user: HydratedDocument<MemberAccountRecord>) {
    user.lastLoginAt = new Date();
    await user.save();
    const sessionToken = await this.jwt.signAsync({
      sub: String(user._id), ver: Number(user.tokenVersion ?? 0),
    }, {
      secret: this.config.getOrThrow<string>('MEMBER_ACCESS_TOKEN_SECRET'),
      issuer: 'dehaat-core', audience: 'dehaat-core-session', expiresIn: AUTH_SESSION_TTL_SECONDS, algorithm: 'HS256',
    });
    return {
      sessionToken,
      member: {
        id: String(user._id), name: user.name, email: user.email, phone: user.phone,
        customerId: user.customerId ? String(user.customerId) : null,
      },
    };
  }

  async createBrowserSession(identifierInput: string, password: string) {
    const user = await this.members.findOne(this.memberIdentifierQuery(identifierInput))
      .select('+passwordHash').exec();
    const passwordValid = user?.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || user.status !== 'active' || !passwordValid) {
      throw new UnauthorizedException('شماره موبایل یا رمز عبور صحیح نیست یا حساب فعال نیست.');
    }
    return this.issueBrowserSession(user);
  }

  async createBrowserSessionByPhone(phoneInput: string) {
    const phone = this.normalizeIranianPhone(phoneInput);
    const user = await this.members.findOne({ phone, status: 'active' }).exec();
    if (!user) throw new UnauthorizedException('برای این شماره حساب فعالی پیدا نشد.');
    return this.issueBrowserSession(user);
  }

  async createBrowserSessionForMember(memberId: string) {
    if (!Types.ObjectId.isValid(memberId)) throw new UnauthorizedException('حساب عضو معتبر نیست.');
    const user = await this.members.findOne({ _id: memberId, status: 'active' }).exec();
    if (!user) throw new UnauthorizedException('حساب عضو فعال نیست.');
    return this.issueBrowserSession(user);
  }

  async getBrowserSession(sessionToken: string) {
    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(sessionToken, {
        secret: this.config.getOrThrow<string>('MEMBER_ACCESS_TOKEN_SECRET'),
        issuer: 'dehaat-core', audience: 'dehaat-core-session', algorithms: ['HS256'],
      });
    } catch { throw new UnauthorizedException('نشست مرکزی معتبر نیست یا منقضی شده است.'); }
    if (!Types.ObjectId.isValid(payload.sub) || typeof payload.ver !== 'number') throw new UnauthorizedException('نشست مرکزی معتبر نیست.');
    const user = await this.members.findOne({ _id: payload.sub, status: 'active' }).select('_id name email phone customerId tokenVersion').lean().exec();
    if (!user || Number(user.tokenVersion ?? 0) !== payload.ver) throw new UnauthorizedException('نشست مرکزی لغو شده است.');
    return { id: String(user._id), name: user.name, email: user.email, phone: user.phone, customerId: user.customerId ? String(user.customerId) : null };
  }

  async authorizeBrowserSession(sessionToken: string, input: { clientId: string; redirectUri: string; codeChallenge: string; state: string; scope?: string }) {
    const member = await this.getBrowserSession(sessionToken);
    const client = this.client(input.clientId, input.redirectUri);
    if (typeof input.codeChallenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(input.codeChallenge) || typeof input.state !== 'string' || input.state.length < 16 || input.state.length > 128) {
      throw new UnauthorizedException('پارامترهای PKCE یا state معتبر نیستند.');
    }
    const requestedScopes = (input.scope ?? 'openid profile organizations capabilities').split(/\s+/).filter(Boolean);
    const scope = [...new Set(requestedScopes.filter(item => client.scopes.includes(item)))];
    if (!scope.includes('openid')) throw new UnauthorizedException('The openid scope is required.');
    const code = randomBytes(32).toString('base64url');
    await this.codes.create({
      codeHash: this.hashCode(code), clientId: client.clientId, audience: client.audience,
      redirectUri: input.redirectUri, codeChallenge: input.codeChallenge,
      memberId: new Types.ObjectId(member.id), scope: scope.join(' '),
      expiresAt: new Date(Date.now() + 90_000), consumedAt: null,
    });
    return { code, state: input.state, redirectUri: input.redirectUri };
  }

  async exchange(input: { code: string; clientId: string; redirectUri: string; codeVerifier: string }) {
    const client = this.client(input.clientId, input.redirectUri);
    const expectedChallenge = this.sha256(input.codeVerifier);
    const codeHash = this.hashCode(input.code);
    const record = await this.codes.findOneAndUpdate({
      codeHash, clientId: client.clientId, audience: client.audience, redirectUri: input.redirectUri,
      codeChallenge: expectedChallenge, expiresAt: { $gt: new Date() }, consumedAt: null,
    }, { $set: { consumedAt: new Date() } }, { returnDocument: 'after' }).exec();
    if (!record) throw new UnauthorizedException('Authorization code is invalid, expired or already used.');
    const user = await this.members.findOne({ _id: record.memberId, status: 'active' }).exec();
    if (!user) throw new UnauthorizedException('Member account is not active.');
    const accessToken = await this.jwt.signAsync({
      sub: String(user._id), azp: client.clientId, scope: record.scope,
      ver: Number(user.tokenVersion ?? 0), name: user.name, email: user.email, phone: user.phone,
    }, {
      secret: this.config.getOrThrow<string>('MEMBER_ACCESS_TOKEN_SECRET'),
      issuer: 'dehaat-core', audience: client.audience, expiresIn: AUTH_SESSION_TTL_SECONDS, algorithm: 'HS256',
    });
    return { accessToken, tokenType: 'Bearer', expiresIn: AUTH_SESSION_TTL_SECONDS, scope: record.scope, audience: client.audience };
  }

  async verifyMemberToken(token: string, audience: string | string[]): Promise<MemberPrincipal> {
    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(token, {
        secret: this.config.getOrThrow<string>('MEMBER_ACCESS_TOKEN_SECRET'),
        issuer: 'dehaat-core', audience: audience as any, algorithms: ['HS256'],
      });
    } catch { throw new UnauthorizedException('Member access token is invalid or expired.'); }
    if (!Types.ObjectId.isValid(payload.sub) || typeof payload.azp !== 'string' ||
        typeof payload.scope !== 'string' || typeof payload.ver !== 'number') {
      throw new UnauthorizedException('Member access token claims are invalid.');
    }
    const member = await this.members.findOne({ _id: payload.sub, status: 'active' }).select('_id tokenVersion name email phone').lean().exec();
    if (!member || Number(member.tokenVersion ?? 0) !== payload.ver) throw new UnauthorizedException('Member session has been revoked.');
    const aud = Array.isArray(payload.aud) ? payload.aud[0] : payload.aud;
    return {
      sub: String(member._id), clientId: payload.azp, audience: String(aud),
      scope: String(payload.scope).split(/\s+/).filter(Boolean),
      name: member.name, email: member.email, phone: member.phone, tokenVersion: Number(member.tokenVersion ?? 0),
    };
  }

  async introspect(token: string, audience: string) {
    const principal = await this.verifyMemberToken(token, audience);
    return { active: true, sub: principal.sub, clientId: principal.clientId, audience: principal.audience,
      scope: principal.scope, name: principal.name, email: principal.email, phone: principal.phone };
  }

  async createMember(input: { name: string; email?: string; phone?: string; username?: string; password: string; status?: string }, createdBy: string) {
    const { password, ...profile } = input;
    const passwordHash = await bcrypt.hash(password, 12);
    return this.members.create({
      ...profile, email: input.email?.trim().toLowerCase(), username: input.username?.trim().toLowerCase(),
      passwordHash, status: input.status ?? 'pending', createdBy: new Types.ObjectId(createdBy),
    });
  }

  async revokeSessions(memberId: string) {
    const member = await this.members.findByIdAndUpdate(memberId, { $inc: { tokenVersion: 1 } }, { returnDocument: 'after' })
      .select('_id name email phone username status tokenVersion').lean().exec();
    if (!member) throw new NotFoundException('Member account not found.');
    return member;
  }

  async revokeMember(memberId: string, status: 'active' | 'pending' | 'suspended') {
    const member = await this.members.findByIdAndUpdate(memberId, { $set: { status }, $inc: { tokenVersion: 1 } }, { returnDocument: 'after' })
      .select('-passwordHash').lean().exec();
    return member;
  }
}

