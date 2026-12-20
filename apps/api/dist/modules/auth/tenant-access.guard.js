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
var TenantAccessGuard_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.TenantAccessGuard = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const mongoose_1 = require("mongoose");
const tenant_model_1 = require("../../common/tenant-model");
const core_integration_service_1 = require("../core-integration/core-integration.service");
const tenant_connection_manager_1 = require("../tenancy/services/tenant-connection.manager");
const business_auth_schemas_1 = require("./business-auth.schemas");
const access_1 = require("./access");
let TenantAccessGuard = TenantAccessGuard_1 = class TenantAccessGuard {
    jwt;
    config;
    core;
    connections;
    logger = new common_1.Logger(TenantAccessGuard_1.name);
    constructor(jwt, config, core, connections) {
        this.jwt = jwt;
        this.config = config;
        this.core = core;
        this.connections = connections;
    }
    async canActivate(context) {
        const request = context.switchToHttp().getRequest();
        const token = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? '')?.[1];
        const secret = this.config.get('BUSINESS_JWT_SECRET');
        if (!secret)
            throw new common_1.ServiceUnavailableException('کلید احراز هویت پنل کسب‌وکار تنظیم نشده است.');
        if (!token)
            throw new common_1.UnauthorizedException('توکن دسترسی ارسال نشده است.');
        let claims;
        try {
            claims = await this.jwt.verifyAsync(token, { secret, algorithms: ['HS256'] });
        }
        catch (error) {
            // Never log the token or secret. The JWT library error class/message is
            // sufficient to distinguish an invalid signature from an expired token.
            const reason = error instanceof Error ? error.name + ': ' + error.message : 'Unknown JWT verification error';
            this.logger.error('Business access-token verification failed (' + reason + ').');
            throw new common_1.UnauthorizedException('توکن دسترسی معتبر نیست یا منقضی شده است.');
        }
        if (typeof claims.sub !== 'string' || !(0, mongoose_1.isObjectIdOrHexString)(claims.sub) ||
            typeof claims.businessId !== 'string' || !(0, mongoose_1.isObjectIdOrHexString)(claims.businessId) ||
            typeof claims.sid !== 'string' || !(0, mongoose_1.isObjectIdOrHexString)(claims.sid) ||
            typeof claims.ver !== 'number')
            throw new common_1.UnauthorizedException('ساختار توکن دسترسی معتبر نیست.');
        const tenant = await this.core.resolveTenant({ businessId: claims.businessId });
        const connection = await this.connections.getTenantConnection(tenant);
        const users = (0, tenant_model_1.tenantModel)(connection, 'BusinessUser', business_auth_schemas_1.BusinessUserSchema, 'business_users');
        const sessions = (0, tenant_model_1.tenantModel)(connection, 'BusinessSession', business_auth_schemas_1.BusinessSessionSchema, 'business_sessions');
        const [user, session] = await Promise.all([
            users.findOne({ _id: claims.sub, isActive: true }).lean().exec(),
            sessions.findOne({ _id: claims.sid, userId: claims.sub, revokedAt: null, expiresAt: { $gt: new Date() } }).lean().exec(),
        ]);
        if (!user || !session || Number(user.tokenVersion ?? 0) !== claims.ver) {
            throw new common_1.UnauthorizedException('نشست کاربری معتبر نیست یا لغو شده است.');
        }
        const roles = (0, tenant_model_1.tenantModel)(connection, 'BusinessRole', business_auth_schemas_1.BusinessRoleSchema, 'business_roles');
        const role = String(user.role ?? '');
        const roleDefinition = await roles.findOne({ code: role, isActive: true }).lean().exec();
        if (!roleDefinition && !access_1.businessRoles.includes(role)) {
            throw new common_1.ForbiddenException('نقش کاربر غیرفعال یا حذف شده است.');
        }
        const permissions = roleDefinition ? (roleDefinition.permissions ?? []) : (0, access_1.permissionsForRole)(role);
        request.tenant = tenant;
        request.tenantConnection = connection;
        request.actor = {
            id: String(user._id), name: String(user.name ?? ''), username: String(user.username ?? ''),
            role, roleName: roleDefinition?.name ?? role, permissions: [...permissions], sessionId: String(session._id),
            authMethod: user.authMethod ?? 'password', coreMemberId: user.coreMemberId ?? null,
            coreOrganizationId: user.coreOrganizationId ?? null, platformCapabilities: user.platformCapabilities ?? [],
        };
        return true;
    }
};
exports.TenantAccessGuard = TenantAccessGuard;
exports.TenantAccessGuard = TenantAccessGuard = TenantAccessGuard_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [jwt_1.JwtService,
        config_1.ConfigService,
        core_integration_service_1.CoreIntegrationService,
        tenant_connection_manager_1.TenantConnectionManager])
], TenantAccessGuard);
//# sourceMappingURL=tenant-access.guard.js.map