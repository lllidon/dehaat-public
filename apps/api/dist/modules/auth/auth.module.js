"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const throttler_1 = require("@nestjs/throttler");
const core_integration_module_1 = require("../core-integration/core-integration.module");
const tenancy_module_1 = require("../tenancy/tenancy.module");
const auth_controller_1 = require("./auth.controller");
const auth_service_1 = require("./auth.service");
const business_permissions_guard_1 = require("./business-permissions.guard");
const tenant_access_guard_1 = require("./tenant-access.guard");
let AuthModule = class AuthModule {
};
exports.AuthModule = AuthModule;
exports.AuthModule = AuthModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        imports: [
            core_integration_module_1.CoreIntegrationModule,
            tenancy_module_1.TenancyModule,
            jwt_1.JwtModule.registerAsync({
                inject: [config_1.ConfigService],
                useFactory: (config) => ({
                    secret: config.get('BUSINESS_JWT_SECRET') ?? 'AUTH_DISABLED_SET_BUSINESS_JWT_SECRET',
                    signOptions: { algorithm: 'HS256' },
                }),
            }),
            throttler_1.ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }]),
        ],
        controllers: [auth_controller_1.AuthController],
        providers: [auth_service_1.AuthService, tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard],
        exports: [auth_service_1.AuthService, tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard, jwt_1.JwtModule],
    })
], AuthModule);
//# sourceMappingURL=auth.module.js.map