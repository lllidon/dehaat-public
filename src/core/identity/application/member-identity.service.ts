import { Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { Model, Types } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { MemberAccountRecord, MemberAuthorizationCodeRecord } from '../infrastructure/persistence/member-identity.schema';

interface OidcClientConfig { clientId: string; audience: string; redirectUris: string[]; scopes: string[]; }
export interface MemberPrincipal { sub: string; clientId: string; audience: string; scope: string[]; name?: string; email?: string; phone?: string; tokenVersion: number; }

@Injectable()
export class MemberIdentityService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectModel(MemberAccountRecord.name) private readonly members: Model<MemberAccountRecord>,
    @InjectModel(MemberAuthorizationCodeRecord.name) private readonly codes: Model<MemberAuthorizationCodeRecord>,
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

  async login(input: { identifier: string; password: string; clientId: string; redirectUri: string; codeChallenge: string; state: string; scope?: string }) {
    const client = this.client(input.clientId, input.redirectUri);
    const identifier = input.identifier.trim().toLowerCase();
    const user = await this.members.findOne({ $or: [{ email: identifier }, { username: identifier }, { phone: input.identifier.trim() }] })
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

  async createBrowserSession(identifierInput: string, password: string) {
    const identifier = identifierInput.trim().toLowerCase();
    const user = await this.members.findOne({ $or: [{ email: identifier }, { username: identifier }, { phone: identifierInput.trim() }] })
      .select('+passwordHash').exec();
    const passwordValid = user?.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || user.status !== 'active' || !passwordValid) throw new UnauthorizedException('نام کاربری یا رمز عبور صحیح نیست یا حساب فعال نیست.');
    user.lastLoginAt = new Date();
    await user.save();
    const sessionToken = await this.jwt.signAsync({
      sub: String(user._id), ver: Number(user.tokenVersion ?? 0),
    }, {
      secret: this.config.getOrThrow<string>('MEMBER_ACCESS_TOKEN_SECRET'),
      issuer: 'dehaat-core', audience: 'dehaat-core-session', expiresIn: 28800, algorithm: 'HS256',
    });
    return { sessionToken, member: { id: String(user._id), name: user.name, email: user.email, phone: user.phone } };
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
    const user = await this.members.findOne({ _id: payload.sub, status: 'active' }).select('_id name email phone tokenVersion').lean().exec();
    if (!user || Number(user.tokenVersion ?? 0) !== payload.ver) throw new UnauthorizedException('نشست مرکزی لغو شده است.');
    return { id: String(user._id), name: user.name, email: user.email, phone: user.phone };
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
    }, { $set: { consumedAt: new Date() } }, { new: true }).exec();
    if (!record) throw new UnauthorizedException('Authorization code is invalid, expired or already used.');
    const user = await this.members.findOne({ _id: record.memberId, status: 'active' }).exec();
    if (!user) throw new UnauthorizedException('Member account is not active.');
    const accessToken = await this.jwt.signAsync({
      sub: String(user._id), azp: client.clientId, scope: record.scope,
      ver: Number(user.tokenVersion ?? 0), name: user.name, email: user.email, phone: user.phone,
    }, {
      secret: this.config.getOrThrow<string>('MEMBER_ACCESS_TOKEN_SECRET'),
      issuer: 'dehaat-core', audience: client.audience, expiresIn: 600, algorithm: 'HS256',
    });
    return { accessToken, tokenType: 'Bearer', expiresIn: 600, scope: record.scope, audience: client.audience };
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
    const member = await this.members.findByIdAndUpdate(memberId, { $inc: { tokenVersion: 1 } }, { new: true })
      .select('_id name email phone username status tokenVersion').lean().exec();
    if (!member) throw new NotFoundException('Member account not found.');
    return member;
  }

  async revokeMember(memberId: string, status: 'active' | 'pending' | 'suspended') {
    const member = await this.members.findByIdAndUpdate(memberId, { $set: { status }, $inc: { tokenVersion: 1 } }, { new: true })
      .select('-passwordHash').lean().exec();
    return member;
  }
}
