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
exports.InventoryController = void 0;
const openapi = require("@nestjs/swagger");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const access_1 = require("../auth/access");
const business_permissions_guard_1 = require("../auth/business-permissions.guard");
const tenant_access_guard_1 = require("../auth/tenant-access.guard");
const inventory_dto_1 = require("./inventory.dto");
const inventory_service_1 = require("./inventory.service");
let InventoryController = class InventoryController {
    inventory;
    async postFinance(r, id) {
        return this.inventory.retryFinancePosting(r, id);
    }
    constructor(inventory) {
        this.inventory = inventory;
    }
    warehouses(request) {
        return this.inventory.listWarehouses(request);
    }
    createWarehouse(request, input) {
        return this.inventory.createWarehouse(request, input);
    }
    updateWarehouse(request, id, input) {
        return this.inventory.updateWarehouse(request, id, input);
    }
    archiveWarehouse(request, id) {
        return this.inventory.archiveWarehouse(request, id);
    }
    ensureMarketplaceSync(request) {
        return this.inventory.ensureMarketplaceSync(request);
    }
    runMarketplaceSync(request) {
        return this.inventory.ensureMarketplaceSync(request, 'manual');
    }
    marketplaceAvailability(request) {
        return this.inventory.listMarketplaceAvailability(request);
    }
    marketplaceSyncStatus(request, productId) {
        return this.inventory.listMarketplaceSyncStatuses(request, productId);
    }
    balances(request, warehouseId, productId, qualityCode) {
        return this.inventory.listBalances(request, warehouseId, productId, qualityCode);
    }
    movements(request, productId, warehouseId, page, limit, qualityCode) {
        return this.inventory.listMovements(request, productId, warehouseId, Number(page) || 1, Number(limit) || 50, qualityCode);
    }
    receive(request, input) {
        return this.inventory.receive(request, input);
    }
    adjust(request, input) {
        return this.inventory.adjust(request, input);
    }
    transfer(request, input) {
        return this.inventory.transfer(request, input);
    }
};
exports.InventoryController = InventoryController;
__decorate([
    (0, common_1.Post)('inventory/movements/:id/post-finance'),
    (0, access_1.RequirePermissions)('inventory.write', 'accounting.write'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "postFinance", null);
__decorate([
    (0, common_1.Get)('warehouses'),
    (0, access_1.RequirePermissions)('warehouses.read'),
    openapi.ApiResponse({ status: 200, type: [Object] }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "warehouses", null);
__decorate([
    (0, common_1.Post)('warehouses'),
    (0, access_1.RequirePermissions)('warehouses.manage'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, inventory_dto_1.WarehouseDto]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "createWarehouse", null);
__decorate([
    (0, common_1.Patch)('warehouses/:id'),
    (0, access_1.RequirePermissions)('warehouses.manage'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "updateWarehouse", null);
__decorate([
    (0, common_1.Delete)('warehouses/:id'),
    (0, access_1.RequirePermissions)('warehouses.manage'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "archiveWarehouse", null);
__decorate([
    (0, common_1.Post)('inventory/marketplace-sync/ensure'),
    (0, access_1.RequirePermissions)('inventory.read'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "ensureMarketplaceSync", null);
__decorate([
    (0, common_1.Post)('inventory/marketplace-sync/run'),
    (0, access_1.RequirePermissions)('inventory.read'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "runMarketplaceSync", null);
__decorate([
    (0, common_1.Get)('inventory/marketplace-availability'),
    (0, access_1.RequirePermissions)('inventory.read'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "marketplaceAvailability", null);
__decorate([
    openapi.ApiQuery({ name: "productId", required: false }),
    (0, common_1.Get)('inventory/marketplace-sync/status'),
    (0, access_1.RequirePermissions)('inventory.read'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('productId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "marketplaceSyncStatus", null);
__decorate([
    openapi.ApiQuery({ name: "warehouseId", required: false }),
    openapi.ApiQuery({ name: "productId", required: false }),
    openapi.ApiQuery({ name: "qualityCode", required: false }),
    (0, common_1.Get)('inventory/balances'),
    (0, access_1.RequirePermissions)('inventory.read'),
    openapi.ApiResponse({ status: 200, type: [Object] }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('warehouseId')),
    __param(2, (0, common_1.Query)('productId')),
    __param(3, (0, common_1.Query)('qualityCode')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "balances", null);
__decorate([
    openapi.ApiQuery({ name: "productId", required: false }),
    openapi.ApiQuery({ name: "warehouseId", required: false }),
    openapi.ApiQuery({ name: "page", required: false }),
    openapi.ApiQuery({ name: "limit", required: false }),
    openapi.ApiQuery({ name: "qualityCode", required: false }),
    (0, common_1.Get)('inventory/movements'),
    (0, access_1.RequirePermissions)('inventory.read'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('productId')),
    __param(2, (0, common_1.Query)('warehouseId')),
    __param(3, (0, common_1.Query)('page')),
    __param(4, (0, common_1.Query)('limit')),
    __param(5, (0, common_1.Query)('qualityCode')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String, String]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "movements", null);
__decorate([
    (0, common_1.Post)('inventory/receipts'),
    (0, access_1.RequirePermissions)('inventory.write'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, inventory_dto_1.InventoryReceiptDto]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "receive", null);
__decorate([
    (0, common_1.Post)('inventory/adjustments'),
    (0, access_1.RequirePermissions)('inventory.write'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, inventory_dto_1.InventoryAdjustmentDto]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "adjust", null);
__decorate([
    (0, common_1.Post)('inventory/transfers'),
    (0, access_1.RequirePermissions)('inventory.write'),
    openapi.ApiResponse({ status: 201 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, inventory_dto_1.InventoryTransferDto]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "transfer", null);
exports.InventoryController = InventoryController = __decorate([
    (0, swagger_1.ApiTags)('inventory'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)(),
    (0, common_1.UseGuards)(tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard),
    __metadata("design:paramtypes", [inventory_service_1.InventoryService])
], InventoryController);
//# sourceMappingURL=inventory.controller.js.map