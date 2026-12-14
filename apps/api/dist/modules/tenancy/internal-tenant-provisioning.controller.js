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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.InternalTenantProvisioningController = void 0;
const openapi = require("@nestjs/swagger");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const tenant_connection_manager_1 = require("./services/tenant-connection.manager");
const tenant_bootstrap_service_1 = require("./tenant-bootstrap.service");
const core_provisioning_guard_1 = require("./core-provisioning.guard");
const provision_tenant_dto_1 = require("./provision-tenant.dto");
let InternalTenantProvisioningController = class InternalTenantProvisioningController {
    connections;
    bootstrap;
    constructor(connections, bootstrap) {
        this.connections = connections;
        this.bootstrap = bootstrap;
    }
    async provision(input) {
        if (input.tenantId !== input.businessId || input.databaseName !== 'dehaat_' + input.businessCode.toLowerCase()) {
            throw new common_1.BadRequestException('Tenant database descriptor is inconsistent.');
        }
        const connection = await this.connections.getTenantConnection({
            tenantId: input.tenantId,
            businessId: input.businessId,
            clusterId: input.clusterId,
            databaseName: input.databaseName,
            schemaVersion: input.schemaVersion ?? 1,
            businessCode: input.businessCode,
        });
        await this.bootstrap.ensure(connection, input.business.name, input.businessCode);
        return { success: true, tenantId: input.tenantId, businessCode: input.businessCode, databaseName: input.databaseName };
    }
};
exports.InternalTenantProvisioningController = InternalTenantProvisioningController;
__decorate([
    (0, common_1.Post)('provision'),
    openapi.ApiResponse({ status: 201 }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [provision_tenant_dto_1.ProvisionTenantDto]),
    __metadata("design:returntype", Promise)
], InternalTenantProvisioningController.prototype, "provision", null);
exports.InternalTenantProvisioningController = InternalTenantProvisioningController = __decorate([
    (0, swagger_1.ApiExcludeController)(),
    (0, common_1.Controller)('internal/tenants'),
    (0, common_1.UseGuards)(core_provisioning_guard_1.CoreProvisioningGuard),
    __metadata("design:paramtypes", [tenant_connection_manager_1.TenantConnectionManager,
        tenant_bootstrap_service_1.TenantBootstrapService])
], InternalTenantProvisioningController);
//# sourceMappingURL=internal-tenant-provisioning.controller.js.map