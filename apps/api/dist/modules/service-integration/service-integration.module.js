"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ServiceIntegrationModule = void 0;
const common_1 = require("@nestjs/common");
const auth_module_1 = require("../auth/auth.module");
const business_permissions_guard_1 = require("../auth/business-permissions.guard");
const tenant_access_guard_1 = require("../auth/tenant-access.guard");
const core_integration_module_1 = require("../core-integration/core-integration.module");
const tenancy_module_1 = require("../tenancy/tenancy.module");
const service_integration_controller_1 = require("./service-integration.controller");
const service_integration_service_1 = require("./service-integration.service");
let ServiceIntegrationModule = class ServiceIntegrationModule {
};
exports.ServiceIntegrationModule = ServiceIntegrationModule;
exports.ServiceIntegrationModule = ServiceIntegrationModule = __decorate([
    (0, common_1.Module)({
        imports: [
            auth_module_1.AuthModule,
            core_integration_module_1.CoreIntegrationModule,
            tenancy_module_1.TenancyModule,
        ],
        controllers: [service_integration_controller_1.BusinessServiceRequestsController],
        // Guards are module-scoped in NestJS. Register the guards used by this
        // controller here, and import the modules that provide their dependencies.
        providers: [service_integration_service_1.ServiceIntegrationService, tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard],
    })
], ServiceIntegrationModule);
//# sourceMappingURL=service-integration.module.js.map