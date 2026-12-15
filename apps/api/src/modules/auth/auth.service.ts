import { BadRequestException, ForbiddenException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';
import { Connection } from 'mongoose';
import { TenantRequest, BusinessActor } from '../../common/tenant-request';
import { tenantModel } from '../../common/tenant-model';
import { CoreIntegrationService, TenantDatabaseDescriptor } from '../core-integration/core-integration.service';
import { TenantConnectionManager } from '../tenancy/services/tenant-connection.manager';
import { TenantBootstrapService } from '../tenancy/tenant-bootstrap.service';
import { BusinessSessionSchema, BusinessUserSchema } from './business-auth.schemas';
import { hashPassword, hashRefreshSecret, verifyPassword } from './password';
import { BusinessLoginDto, BusinessLookupDto, CoreAccountLoginDto, ChangeBusinessPasswordDto, MemberSsoSessionDto } from './auth.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly core: CoreIntegrationService,
    private readonly connections: TenantConnectionManager,
    private readonly bootstrap: TenantBootstrapService,
  ) {}

  private models(connection: Connection) {
    return {
      users: tenantModel<any>(connection, 'BusinessUser', BusinessUserSchema, 'business_users'),
      sessions: tenantModel<any>(connection, 'BusinessSession', BusinessSessionSchema, 'business_sessions'),
    };
  }
  private accessTtl(): number { return this.config.get<number>('BUSINESS_ACCESS_TOKEN_TTL', 604800); }
  private refreshTtlDays(): number { return this.config.get<number>('BUSINESS_REFRESH_TOKEN_TTL_DAYS', 7); }

  private async issueSession(descriptor: TenantDatabaseDescriptor, connection: Connection, user: any, authMethod: 'password' | 'core' | 'sso', userAgent?: string) {
    const { sessions } = this.models(connection);
    const secret = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + this.refreshTtlDays() * 86_400_000);
    const session = await sessions.create({
      userId: user._id, refreshTokenHash: hashRefreshSecret(secret), authMethod, expiresAt,
      userAgent: userAgent?.slice(0, 300), lastUsedAt: new Date(),
    });
    const accessToken = await this.jwt.signAsync({
      sub: String(user._id), businessId: descriptor.businessId,
      sid: String(session._id), ver: Number(user.tokenVersion ?? 0),
    }, {
      secret: this.config.getOrThrow<string>('BUSINESS_JWT_SECRET'),
      expiresIn: this.accessTtl(), algorithm: 'HS256',
    });
    return {
      accessToken, refreshToken: descriptor.businessId + '.' + String(session._id) + '.' + secret,
      tokenType: 'Bearer', expiresIn: this.accessTtl(), user: this.userView(user), business: descriptor.business,
    };
  }

  private userView(user: any) {
    return {
      id: String(user._id), name: user.name, username: user.username, phone: user.phone,
      email: user.email, role: user.role, branchIds: user.branchIds ?? [],
      warehouseIds: user.warehouseIds ?? [], isActive: user.isActive !== false,
      authMethod: user.authMethod ?? 'password', coreOrganizationId: user.coreOrganizationId ?? null,
      platformCapabilities: user.platformCapabilities ?? [],
    };
  }

  async login(input: BusinessLoginDto, userAgent?: string) {
    if (this.core.isCoreIntegrationEnabled() && Boolean(input.businessId) === Boolean(input.businessCode)) throw new BadRequestException('کد چهارحرفی کسب‌وکار را وارد کنید.');
    const descriptor = await this.core.resolveTenant(input.businessId
      ? { businessId: input.businessId }
      : input.businessCode ? { businessCode: input.businessCode } : {});
    const connection = await this.connections.getTenantConnection(descriptor);
    await this.bootstrap.ensure(connection, descriptor.business.name, descriptor.business.code ?? descriptor.businessCode);
    const { users } = this.models(connection);
    const identifier = input.username.trim().toLowerCase();
    const user = await users.findOne({ $or: [{ username: identifier }, { phone: input.username.trim() }] }).select('+passwordHash').exec();
    const valid = await verifyPassword(input.password, user?.passwordHash);
    if (!user || user.isActive === false || !valid) throw new UnauthorizedException('نام کاربری یا رمز عبور صحیح نیست.');
    user.lastLoginAt = new Date();
    user.authMethod = 'password';
    await user.save();
    return this.issueSession(descriptor, connection, user, 'password', userAgent);
  }

  async lookupBusiness(input: BusinessLookupDto) {
    if (!this.core.isCoreIntegrationEnabled()) throw new ForbiddenException('در حالت مستقل، انتخاب کسب‌وکار مرکزی غیرفعال است.');
    const identifier = input.identifier.trim();
    const descriptor = /^(?:[A-Za-z]{3}|[A-Za-z]{4})$/.test(identifier)
      ? await this.core.resolveTenant({ businessCode: identifier.toUpperCase() })
      : /^[a-f\d]{24}$/i.test(identifier)
        ? await this.core.resolveTenant({ businessId: identifier })
        : await this.core.resolveTenant({ businessName: identifier });
    return {
      businessId: descriptor.businessId,
      businessCode: descriptor.businessCode ?? descriptor.business.code,
      business: { name: descriptor.business.name },
    };
  }

  async coreSession(input: CoreAccountLoginDto, userAgent?: string) {
    if (!this.core.isCoreIntegrationEnabled()) throw new ForbiddenException('ورود مرکزی در حالت مستقل فعال نیست.');
    const token = await this.core.authenticateMarketplaceAccount(input.username, input.password);
    const descriptor = await this.core.resolveTenant({
      ...(input.businessCode ? { businessCode: input.businessCode.toUpperCase() } : {}),
      coreAccessToken: token,
    });
    const connection = await this.connections.getTenantConnection(descriptor);
    await this.bootstrap.ensure(connection, descriptor.business.name, descriptor.business.code ?? descriptor.businessCode);
    const { users } = this.models(connection);
    const coreMemberId = descriptor.business.coreMemberId;
    let user = await users.findOne({ coreMemberId }).exec();
    if (!user) {
      user = await users.create({
        coreMemberId, username: 'owner_' + coreMemberId.slice(-8),
        name: descriptor.business.name, phone: descriptor.business.phone,
        email: descriptor.business.email, role: 'owner', isActive: true,
      });
    } else {
      if (user.isActive === false) throw new ForbiddenException('حساب مدیر این کسب‌وکار غیرفعال شده است.');
      user.name = descriptor.business.name;
      user.phone = descriptor.business.phone;
      user.email = descriptor.business.email;
      user.role = 'owner';
      await user.save();
    }
    return this.issueSession(descriptor, connection, user, 'core', userAgent);
  }


  async ssoSession(input: MemberSsoSessionDto, userAgent?: string) {
    let stage = 'resolve-core-member-and-organization';
    try {
      const descriptor = await this.core.resolveTenantForMember(input.memberAccessToken, input.organizationCode);
      stage = 'connect-tenant-database';
      const connection = await this.connections.getTenantConnection(descriptor);
      stage = 'bootstrap-tenant';
      await this.bootstrap.ensure(connection, descriptor.business.name, descriptor.business.code ?? descriptor.businessCode);
      stage = 'resolve-or-create-business-member';
      const { users } = this.models(connection);
      const memberId = descriptor.member!.id;
      const role = descriptor.membership!.businessRole;
      let user = await users.findOne({ coreMemberId: memberId }).exec();
      if (!user) {
        user = await users.create({
          coreMemberId: memberId, coreOrganizationId: descriptor.businessId,
          username: 'member_' + memberId.slice(-10), name: descriptor.member!.name || descriptor.business.name,
          phone: descriptor.member!.phone || descriptor.business.phone, email: descriptor.member!.email || descriptor.business.email,
          role, platformCapabilities: descriptor.capabilities ?? [], authMethod: 'sso', isActive: true,
        });
      } else {
        if (user.isActive === false) throw new ForbiddenException('دسترسی این عضو در کسب‌وکار غیرفعال شده است.');
        user.coreOrganizationId = descriptor.businessId;
        user.name = descriptor.member!.name || descriptor.business.name;
        user.phone = descriptor.member!.phone || descriptor.business.phone;
        user.email = descriptor.member!.email || descriptor.business.email;
        user.role = role;
        user.platformCapabilities = descriptor.capabilities ?? [];
        user.authMethod = 'sso';
        await user.save();
      }
      stage = 'issue-business-session';
      return await this.issueSession(descriptor, connection, user, 'sso', userAgent);
    } catch (error) {
      const status = typeof error === 'object' && error !== null && 'getStatus' in error &&
        typeof (error as { getStatus?: unknown }).getStatus === 'function'
        ? (error as { getStatus: () => number }).getStatus()
        : 500;
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error('SSO session failed at stage=' + stage + ' status=' + status + ': ' + message);
      throw error;
    }
  }

  async refresh(rawToken: string, userAgent?: string) {
    const match = /^([a-f\d]{24})\.([a-f\d]{24})\.([A-Za-z0-9_-]{60,70})$/i.exec(rawToken);
    if (!match) throw new UnauthorizedException('توکن تمدید معتبر نیست.');
    const [, businessId, sessionId, secret] = match;
    const descriptor = await this.core.resolveTenant({ businessId });
    const connection = await this.connections.getTenantConnection(descriptor);
    const { users, sessions } = this.models(connection);
    const oldHash = hashRefreshSecret(secret);
    const session = await sessions.findOne({
      _id: sessionId, refreshTokenHash: oldHash, revokedAt: null, expiresAt: { $gt: new Date() },
    }).select('+refreshTokenHash').exec();
    if (!session) throw new UnauthorizedException('نشست منقضی یا لغو شده است.');
    const user = await users.findOne({ _id: session.userId, isActive: true }).exec();
    if (!user) throw new UnauthorizedException('حساب کاربری غیرفعال است.');

    const nextSecret = randomBytes(48).toString('base64url');
    const nextHash = hashRefreshSecret(nextSecret);
    const nextExpiry = new Date(Date.now() + this.refreshTtlDays() * 86_400_000);
    const rotated = await sessions.updateOne(
      { _id: session._id, refreshTokenHash: oldHash, revokedAt: null, expiresAt: { $gt: new Date() } },
      { $set: { refreshTokenHash: nextHash, expiresAt: nextExpiry, lastUsedAt: new Date(), userAgent: userAgent?.slice(0, 300) } },
    );
    if (rotated.modifiedCount !== 1) throw new UnauthorizedException('توکن تمدید قبلاً استفاده شده است.');
    const accessToken = await this.jwt.signAsync({
      sub: String(user._id), businessId: descriptor.businessId, sid: String(session._id),
      ver: Number(user.tokenVersion ?? 0),
    }, {
      secret: this.config.getOrThrow<string>('BUSINESS_JWT_SECRET'),
      expiresIn: this.accessTtl(), algorithm: 'HS256',
    });
    return {
      accessToken, refreshToken: businessId + '.' + sessionId + '.' + nextSecret,
      tokenType: 'Bearer', expiresIn: this.accessTtl(), user: this.userView(user), business: descriptor.business,
    };
  }

  async logout(request: TenantRequest) {
    const { sessions } = this.models(request.tenantConnection);
    await sessions.updateOne({ _id: request.actor.sessionId, userId: request.actor.id, revokedAt: null }, { $set: { revokedAt: new Date() } });
    return { success: true };
  }
  me(actor: BusinessActor) { return actor; }

  async changePassword(request: TenantRequest, input: ChangeBusinessPasswordDto) {
    const { users, sessions } = this.models(request.tenantConnection);
    const user = await users.findById(request.actor.id).select('+passwordHash').exec();
    if (!user?.passwordHash || !await verifyPassword(input.currentPassword, user.passwordHash)) {
      throw new UnauthorizedException('رمز عبور فعلی صحیح نیست.');
    }
    user.passwordHash = await hashPassword(input.newPassword);
    user.tokenVersion = Number(user.tokenVersion ?? 0) + 1;
    await user.save();
    await sessions.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
    return { success: true, message: 'رمز عبور تغییر کرد؛ دوباره وارد شوید.' };
  }
}
