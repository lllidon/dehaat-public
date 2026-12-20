"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var AuthService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const node_crypto_1 = require("node:crypto");
const tenant_model_1 = require("../../common/tenant-model");
const core_integration_service_1 = require("../core-integration/core-integration.service");
const tenant_connection_manager_1 = require("../tenancy/services/tenant-connection.manager");
const tenant_bootstrap_service_1 = require("../tenancy/tenant-bootstrap.service");
const business_auth_schemas_1 = require("./business-auth.schemas");
const password_1 = require("./password");
let AuthService = AuthService_1 = class AuthService {
    jwt;
    config;
    core;
    connections;
    bootstrap;
    logger = new common_1.Logger(AuthService_1.name);
    constructor(jwt, config, core, connections, bootstrap) {
        this.jwt = jwt;
        this.config = config;
        this.core = core;
        this.connections = connections;
        this.bootstrap = bootstrap;
    }
    models(connection) {
        return {
            users: (0, tenant_model_1.tenantModel)(connection, 'BusinessUser', business_auth_schemas_1.BusinessUserSchema, 'business_users'),
            sessions: (0, tenant_model_1.tenantModel)(connection, 'BusinessSession', business_auth_schemas_1.BusinessSessionSchema, 'business_sessions'),
        };
    }
    accessTtl() { return this.config.get('BUSINESS_ACCESS_TOKEN_TTL', 604800); }
    refreshTtlDays() { return this.config.get('BUSINESS_REFRESH_TOKEN_TTL_DAYS', 7); }
    async issueSession(descriptor, connection, user, authMethod, userAgent) {
        const { sessions } = this.models(connection);
        const secret = (0, node_crypto_1.randomBytes)(48).toString('base64url');
        const expiresAt = new Date(Date.now() + this.refreshTtlDays() * 86_400_000);
        const session = await sessions.create({
            userId: user._id, refreshTokenHash: (0, password_1.hashRefreshSecret)(secret), authMethod, expiresAt,
            userAgent: userAgent?.slice(0, 300), lastUsedAt: new Date(),
        });
        const accessToken = await this.jwt.signAsync({
            sub: String(user._id), businessId: descriptor.businessId,
            sid: String(session._id), ver: Number(user.tokenVersion ?? 0),
        }, {
            secret: this.config.getOrThrow('BUSINESS_JWT_SECRET'),
            expiresIn: this.accessTtl(), algorithm: 'HS256',
        });
        return {
            accessToken, refreshToken: descriptor.businessId + '.' + String(session._id) + '.' + secret,
            tokenType: 'Bearer', expiresIn: this.accessTtl(), user: this.userView(user), business: descriptor.business,
        };
    }
    userView(user) {
        return {
            id: String(user._id), name: user.name, username: user.username, phone: user.phone,
            email: user.email, role: user.role, branchIds: user.branchIds ?? [],
            warehouseIds: user.warehouseIds ?? [], isActive: user.isActive !== false,
            authMethod: user.authMethod ?? 'password', coreOrganizationId: user.coreOrganizationId ?? null,
            platformCapabilities: user.platformCapabilities ?? [],
        };
    }
    async login(input, userAgent) {
        if (this.core.isCoreIntegrationEnabled() && Boolean(input.businessId) === Boolean(input.businessCode))
            throw new common_1.BadRequestException('کد چهارحرفی کسب‌وکار را وارد کنید.');
        const descriptor = await this.core.resolveTenant(input.businessId
            ? { businessId: input.businessId }
            : input.businessCode ? { businessCode: input.businessCode } : {});
        const connection = await this.connections.getTenantConnection(descriptor);
        await this.bootstrap.ensure(connection, descriptor.business.name, descriptor.business.code ?? descriptor.businessCode);
        const { users } = this.models(connection);
        const identifier = input.username.trim().toLowerCase();
        const user = await users.findOne({ $or: [{ username: identifier }, { phone: input.username.trim() }] }).select('+passwordHash').exec();
        const valid = await (0, password_1.verifyPassword)(input.password, user?.passwordHash);
        if (!user || user.isActive === false || !valid)
            throw new common_1.UnauthorizedException('نام کاربری یا رمز عبور صحیح نیست.');
        user.lastLoginAt = new Date();
        user.authMethod = 'password';
        await user.save();
        return this.issueSession(descriptor, connection, user, 'password', userAgent);
    }
    async lookupBusiness(input) {
        if (!this.core.isCoreIntegrationEnabled())
            throw new common_1.ForbiddenException('در حالت مستقل، انتخاب کسب‌وکار مرکزی غیرفعال است.');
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
    async coreSession(input, userAgent) {
        if (!this.core.isCoreIntegrationEnabled())
            throw new common_1.ForbiddenException('ورود مرکزی در حالت مستقل فعال نیست.');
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
        }
        else {
            if (user.isActive === false)
                throw new common_1.ForbiddenException('حساب مدیر این کسب‌وکار غیرفعال شده است.');
            user.name = descriptor.business.name;
            user.phone = descriptor.business.phone;
            user.email = descriptor.business.email;
            user.role = 'owner';
            await user.save();
        }
        return this.issueSession(descriptor, connection, user, 'core', userAgent);
    }
    async ssoSession(input, userAgent) {
        let stage = 'resolve-core-member-and-organization';
        try {
            const descriptor = await this.core.resolveTenantForMember(input.memberAccessToken, input.organizationCode);
            stage = 'connect-tenant-database';
            const connection = await this.connections.getTenantConnection(descriptor);
            stage = 'bootstrap-tenant';
            await this.bootstrap.ensure(connection, descriptor.business.name, descriptor.business.code ?? descriptor.businessCode);
            stage = 'resolve-or-create-business-member';
            const { users } = this.models(connection);
            const memberId = descriptor.member.id;
            const role = descriptor.membership.businessRole;
            let user = await users.findOne({ coreMemberId: memberId }).exec();
            if (!user) {
                user = await users.create({
                    coreMemberId: memberId, coreOrganizationId: descriptor.businessId,
                    username: 'member_' + memberId.slice(-10), name: descriptor.member.name || descriptor.business.name,
                    phone: descriptor.member.phone || descriptor.business.phone, email: descriptor.member.email || descriptor.business.email,
                    role, platformCapabilities: descriptor.capabilities ?? [], authMethod: 'sso', isActive: true,
                });
            }
            else {
                if (user.isActive === false)
                    throw new common_1.ForbiddenException('دسترسی این عضو در کسب‌وکار غیرفعال شده است.');
                user.coreOrganizationId = descriptor.businessId;
                user.name = descriptor.member.name || descriptor.business.name;
                user.phone = descriptor.member.phone || descriptor.business.phone;
                user.email = descriptor.member.email || descriptor.business.email;
                user.role = role;
                user.platformCapabilities = descriptor.capabilities ?? [];
                user.authMethod = 'sso';
                await user.save();
            }
            stage = 'issue-business-session';
            return await this.issueSession(descriptor, connection, user, 'sso', userAgent);
        }
        catch (error) {
            const status = typeof error === 'object' && error !== null && 'getStatus' in error &&
                typeof error.getStatus === 'function'
                ? error.getStatus()
                : 500;
            const message = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error('SSO session failed at stage=' + stage + ' status=' + status + ': ' + message);
            throw error;
        }
    }
    async refresh(rawToken, userAgent) {
        const match = /^([a-f\d]{24})\.([a-f\d]{24})\.([A-Za-z0-9_-]{60,70})$/i.exec(rawToken);
        if (!match)
            throw new common_1.UnauthorizedException('توکن تمدید معتبر نیست.');
        const [, businessId, sessionId, secret] = match;
        const descriptor = await this.core.resolveTenant({ businessId });
        const connection = await this.connections.getTenantConnection(descriptor);
        const { users, sessions } = this.models(connection);
        const oldHash = (0, password_1.hashRefreshSecret)(secret);
        const session = await sessions.findOne({
            _id: sessionId, refreshTokenHash: oldHash, revokedAt: null, expiresAt: { $gt: new Date() },
        }).select('+refreshTokenHash').exec();
        if (!session)
            throw new common_1.UnauthorizedException('نشست منقضی یا لغو شده است.');
        const user = await users.findOne({ _id: session.userId, isActive: true }).exec();
        if (!user)
            throw new common_1.UnauthorizedException('حساب کاربری غیرفعال است.');
        const nextSecret = (0, node_crypto_1.randomBytes)(48).toString('base64url');
        const nextHash = (0, password_1.hashRefreshSecret)(nextSecret);
        const nextExpiry = new Date(Date.now() + this.refreshTtlDays() * 86_400_000);
        const rotated = await sessions.updateOne({ _id: session._id, refreshTokenHash: oldHash, revokedAt: null, expiresAt: { $gt: new Date() } }, { $set: { refreshTokenHash: nextHash, expiresAt: nextExpiry, lastUsedAt: new Date(), userAgent: userAgent?.slice(0, 300) } });
        if (rotated.modifiedCount !== 1)
            throw new common_1.UnauthorizedException('توکن تمدید قبلاً استفاده شده است.');
        const accessToken = await this.jwt.signAsync({
            sub: String(user._id), businessId: descriptor.businessId, sid: String(session._id),
            ver: Number(user.tokenVersion ?? 0),
        }, {
            secret: this.config.getOrThrow('BUSINESS_JWT_SECRET'),
            expiresIn: this.accessTtl(), algorithm: 'HS256',
        });
        return {
            accessToken, refreshToken: businessId + '.' + sessionId + '.' + nextSecret,
            tokenType: 'Bearer', expiresIn: this.accessTtl(), user: this.userView(user), business: descriptor.business,
        };
    }
    async logout(request) {
        const { sessions } = this.models(request.tenantConnection);
        await sessions.updateOne({ _id: request.actor.sessionId, userId: request.actor.id, revokedAt: null }, { $set: { revokedAt: new Date() } });
        return { success: true };
    }
    me(actor) { return actor; }
    async changePassword(request, input) {
        const { users, sessions } = this.models(request.tenantConnection);
        const user = await users.findById(request.actor.id).select('+passwordHash').exec();
        if (!user?.passwordHash || !await (0, password_1.verifyPassword)(input.currentPassword, user.passwordHash)) {
            throw new common_1.UnauthorizedException('رمز عبور فعلی صحیح نیست.');
        }
        user.passwordHash = await (0, password_1.hashPassword)(input.newPassword);
        user.tokenVersion = Number(user.tokenVersion ?? 0) + 1;
        await user.save();
        await sessions.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
        return { success: true, message: 'رمز عبور تغییر کرد؛ دوباره وارد شوید.' };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = AuthService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [jwt_1.JwtService,
        config_1.ConfigService,
        core_integration_service_1.CoreIntegrationService,
        tenant_connection_manager_1.TenantConnectionManager,
        tenant_bootstrap_service_1.TenantBootstrapService])
], AuthService);
//# sourceMappingURL=auth.service.js.map