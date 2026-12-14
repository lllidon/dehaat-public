"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProducerIntegrationModule = void 0;
const common_1 = require("@nestjs/common");
const core_integration_module_1 = require("../core-integration/core-integration.module");
const auth_module_1 = require("../auth/auth.module");
const tenancy_module_1 = require("../tenancy/tenancy.module");
const tenant_access_guard_1 = require("../auth/tenant-access.guard");
const business_permissions_guard_1 = require("../auth/business-permissions.guard");
const producer_profile_controller_1 = require("./producer-profile.controller");
let ProducerIntegrationModule = class ProducerIntegrationModule {
};
exports.ProducerIntegrationModule = ProducerIntegrationModule;
exports.ProducerIntegrationModule = ProducerIntegrationModule = __decorate([
    (0, common_1.Module)({
        imports: [
            auth_module_1.AuthModule,
            core_integration_module_1.CoreIntegrationModule,
            tenancy_module_1.TenancyModule,
        ],
        controllers: [producer_profile_controller_1.BusinessProducerProfileController],
        // Guards are module-scoped in NestJS. Register them in the module that owns
        // the controller; tenant database infrastructure remains in TenancyModule.
        providers: [tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard],
    })
], ProducerIntegrationModule);
//# sourceMappingURL=producer-integration.module.js.map