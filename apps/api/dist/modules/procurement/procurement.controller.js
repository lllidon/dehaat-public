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
exports.ProcurementController = void 0;
const openapi = require("@nestjs/swagger");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const access_1 = require("../auth/access");
const business_permissions_guard_1 = require("../auth/business-permissions.guard");
const tenant_access_guard_1 = require("../auth/tenant-access.guard");
const procurement_dto_1 = require("./procurement.dto");
const procurement_service_1 = require("./procurement.service");
let ProcurementController = class ProcurementController {
    procurement;
    constructor(procurement) {
        this.procurement = procurement;
    }
    listPurchaseInvoices(request, page, limit, status, search) {
        return this.procurement.listPurchaseInvoices(request, Number(page) || 1, Number(limit) || 25, status, search);
    }
    getPurchaseInvoice(request, id) {
        return this.procurement.getPurchaseInvoice(request, id);
    }
    createPurchaseInvoice(request, input) {
        return this.procurement.createPurchaseInvoice(request, input);
    }
    receivePurchaseInvoice(request, id) {
        return this.procurement.receivePurchaseInvoice(request, id);
    }
};
exports.ProcurementController = ProcurementController;
__decorate([
    openapi.ApiQuery({ name: "page", required: false }),
    openapi.ApiQuery({ name: "limit", required: false }),
    openapi.ApiQuery({ name: "status", required: false }),
    openapi.ApiQuery({ name: "search", required: false }),
    (0, common_1.Get)('purchase-invoices'),
    (0, access_1.RequirePermissions)('procurement.manage'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('page')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('status')),
    __param(4, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String]),
    __metadata("design:returntype", void 0)
], ProcurementController.prototype, "listPurchaseInvoices", null);
__decorate([
    (0, common_1.Get)('purchase-invoices/:id'),
    (0, access_1.RequirePermissions)('procurement.manage'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], ProcurementController.prototype, "getPurchaseInvoice", null);
__decorate([
    (0, common_1.Post)('purchase-invoices'),
    (0, access_1.RequirePermissions)('procurement.manage'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, procurement_dto_1.CreatePurchaseInvoiceDto]),
    __metadata("design:returntype", void 0)
], ProcurementController.prototype, "createPurchaseInvoice", null);
__decorate([
    (0, common_1.Post)('purchase-invoices/:id/receive'),
    (0, access_1.RequirePermissions)('procurement.manage', 'inventory.write'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], ProcurementController.prototype, "receivePurchaseInvoice", null);
exports.ProcurementController = ProcurementController = __decorate([
    (0, swagger_1.ApiTags)('procurement'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('procurement'),
    (0, common_1.UseGuards)(tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard),
    __metadata("design:paramtypes", [procurement_service_1.ProcurementService])
], ProcurementController);
//# sourceMappingURL=procurement.controller.js.map