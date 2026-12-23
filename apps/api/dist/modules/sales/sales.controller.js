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
exports.SalesController = void 0;
const openapi = require("@nestjs/swagger");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const access_1 = require("../auth/access");
const business_permissions_guard_1 = require("../auth/business-permissions.guard");
const tenant_access_guard_1 = require("../auth/tenant-access.guard");
const sales_dto_1 = require("./sales.dto");
const sales_service_1 = require("./sales.service");
let SalesController = class SalesController {
    sales;
    constructor(sales) {
        this.sales = sales;
    }
    createCart(request, input) {
        return this.sales.createCart(request, input);
    }
    getCart(request, id) {
        return this.sales.getCart(request, id);
    }
    addItem(request, id, input) {
        return this.sales.addCartItem(request, id, input);
    }
    updateItem(request, id, itemId, input) {
        return this.sales.updateCartItem(request, id, itemId, input);
    }
    removeItem(request, id, itemId) {
        return this.sales.removeCartItem(request, id, itemId);
    }
    convertCart(request, id, key) {
        return this.sales.convertCart(request, id, key ?? '');
    }
    notifications(request) { return this.sales.businessNotifications(request); }
    readAllNotifications(request) { return this.sales.readBusinessNotifications(request); }
    readNotification(request, id) { return this.sales.readBusinessNotifications(request, id); }
    marketplaceOrderDiagnostics(request, orderNumber) {
        const value = orderNumber?.trim();
        if (value && !/^[a-zA-Z0-9-]{1,80}$/.test(value)) {
            throw new common_1.BadRequestException('شماره سفارش برای ردیابی معتبر نیست.');
        }
        return this.sales.marketplaceOrderDiagnostics(request, value);
    }
    syncCoreFinance(request) { return this.sales.syncCoreFinancialOrders(request); }
    coreMarketplaceOrders(request) {
        return this.sales.listCoreMarketplaceOrders(request);
    }
    coreMarketplaceOrder(request, orderCode) {
        return this.sales.getCoreMarketplaceOrder(request, orderCode);
    }
    updateCoreMarketplaceOrder(request, orderCode, toStatus) {
        return this.sales.updateCoreMarketplaceOrder(request, orderCode, toStatus);
    }
    confirmCoreMarketplacePickup(request, orderCode, code) {
        return this.sales.confirmCoreMarketplacePickup(request, orderCode, code);
    }
    updateMarketplaceFulfillment(request, orderId, input) {
        return this.sales.updateMarketplaceFulfillment(request, orderId, input.status, input.status === 'accepted'
            ? { loadingDate: input.loadingDate, loadingSlot: input.loadingSlot }
            : undefined);
    }
    invoices(request, page, limit, status, search) {
        return this.sales.listInvoices(request, Number(page) || 1, Number(limit) || 25, status, search);
    }
    invoice(request, id) {
        return this.sales.getInvoice(request, id);
    }
    issue(request, id) {
        return this.sales.issueInvoice(request, id);
    }
    addPayment(request, id, input) {
        return this.sales.addPayment(request, id, input);
    }
    void(request, id) {
        return this.sales.voidInvoice(request, id);
    }
};
exports.SalesController = SalesController;
__decorate([
    (0, common_1.Post)('carts'),
    (0, access_1.RequirePermissions)('carts.manage'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, sales_dto_1.CreateCartDto]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "createCart", null);
__decorate([
    (0, common_1.Get)('carts/:id'),
    (0, access_1.RequirePermissions)('carts.manage'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "getCart", null);
__decorate([
    (0, common_1.Post)('carts/:id/items'),
    (0, access_1.RequirePermissions)('carts.manage'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, sales_dto_1.CartItemDto]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "addItem", null);
__decorate([
    (0, common_1.Patch)('carts/:id/items/:itemId'),
    (0, access_1.RequirePermissions)('carts.manage'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Param)('itemId')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, sales_dto_1.UpdateCartItemDto]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "updateItem", null);
__decorate([
    (0, common_1.Delete)('carts/:id/items/:itemId'),
    (0, access_1.RequirePermissions)('carts.manage'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Param)('itemId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "removeItem", null);
__decorate([
    (0, common_1.Post)('carts/:id/convert'),
    (0, swagger_1.ApiOperation)({ summary: 'تبدیل سبد خرید به پیش‌فاکتور/فاکتور' }),
    (0, swagger_1.ApiHeader)({ name: 'Idempotency-Key', required: true, description: 'کلید یکتای ۸ تا ۱۸۰ کاراکتری برای جلوگیری از تبدیل تکراری سبد خرید' }),
    (0, access_1.RequirePermissions)('invoices.create'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Headers)('idempotency-key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "convertCart", null);
__decorate([
    (0, common_1.Get)('notifications'),
    (0, access_1.RequirePermissions)('invoices.read'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "notifications", null);
__decorate([
    (0, common_1.Post)('notifications/read-all'),
    (0, access_1.RequirePermissions)('invoices.read'),
    openapi.ApiResponse({ status: 201 }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "readAllNotifications", null);
__decorate([
    (0, common_1.Post)('notifications/:id/read'),
    (0, access_1.RequirePermissions)('invoices.read'),
    openapi.ApiResponse({ status: 201 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "readNotification", null);
__decorate([
    openapi.ApiQuery({ name: "orderNumber", required: false }),
    (0, common_1.Get)('marketplace-orders/diagnostics'),
    (0, access_1.RequirePermissions)('invoices.read'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('orderNumber')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "marketplaceOrderDiagnostics", null);
__decorate([
    (0, common_1.Post)('marketplace-orders/core/finance-sync'),
    (0, access_1.RequirePermissions)('accounting.write'),
    openapi.ApiResponse({ status: 201 }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "syncCoreFinance", null);
__decorate([
    (0, common_1.Get)('marketplace-orders/core'),
    (0, access_1.RequirePermissions)('invoices.read'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "coreMarketplaceOrders", null);
__decorate([
    (0, common_1.Get)('marketplace-orders/core/:orderCode'),
    (0, access_1.RequirePermissions)('invoices.read'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('orderCode')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "coreMarketplaceOrder", null);
__decorate([
    (0, common_1.Patch)('marketplace-orders/core/:orderCode/status'),
    (0, access_1.RequirePermissions)('invoices.issue'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('orderCode')),
    __param(2, (0, common_1.Body)('toStatus')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "updateCoreMarketplaceOrder", null);
__decorate([
    (0, common_1.Post)('marketplace-orders/core/:orderCode/pickup/confirm'),
    (0, access_1.RequirePermissions)('invoices.issue'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('orderCode')),
    __param(2, (0, common_1.Body)('code')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "confirmCoreMarketplacePickup", null);
__decorate([
    (0, common_1.Patch)('marketplace-orders/:orderId/fulfillment'),
    (0, swagger_1.ApiOperation)({ summary: 'به‌روزرسانی مرحله آماده‌سازی سفارش بازارگاه' }),
    (0, access_1.RequirePermissions)('invoices.issue'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('orderId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, sales_dto_1.UpdateMarketplaceFulfillmentDto]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "updateMarketplaceFulfillment", null);
__decorate([
    openapi.ApiQuery({ name: "page", required: false }),
    openapi.ApiQuery({ name: "limit", required: false }),
    openapi.ApiQuery({ name: "status", required: false }),
    openapi.ApiQuery({ name: "search", required: false }),
    (0, common_1.Get)('invoices'),
    (0, access_1.RequirePermissions)('invoices.read'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('page')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('status')),
    __param(4, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "invoices", null);
__decorate([
    (0, common_1.Get)('invoices/:id'),
    (0, access_1.RequirePermissions)('invoices.read'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "invoice", null);
__decorate([
    (0, common_1.Post)('invoices/:id/issue'),
    (0, access_1.RequirePermissions)('invoices.issue'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "issue", null);
__decorate([
    (0, common_1.Post)('invoices/:id/payments'),
    (0, access_1.RequirePermissions)('payments.create'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, sales_dto_1.InvoicePaymentDto]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "addPayment", null);
__decorate([
    (0, common_1.Post)('invoices/:id/void'),
    (0, access_1.RequirePermissions)('invoices.issue'),
    openapi.ApiResponse({ status: 201 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], SalesController.prototype, "void", null);
exports.SalesController = SalesController = __decorate([
    (0, swagger_1.ApiTags)('sales'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)(),
    (0, common_1.UseGuards)(tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard),
    __metadata("design:paramtypes", [sales_service_1.SalesService])
], SalesController);
//# sourceMappingURL=sales.controller.js.map