"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SalesModule = void 0;
const sales_return_service_1 = require("./sales-return.service");
const sales_return_controller_1 = require("./sales-return.controller");
const common_1 = require("@nestjs/common");
const core_integration_module_1 = require("../core-integration/core-integration.module");
const tenancy_module_1 = require("../tenancy/tenancy.module");
const accounting_module_1 = require("../accounting/accounting.module");
const catalog_module_1 = require("../catalog/catalog.module");
const inventory_module_1 = require("../inventory/inventory.module");
const sales_controller_1 = require("./sales.controller");
const sales_service_1 = require("./sales.service");
const marketplace_order_sync_scheduler_1 = require("./marketplace-order-sync.scheduler");
let SalesModule = class SalesModule {
};
exports.SalesModule = SalesModule;
exports.SalesModule = SalesModule = __decorate([
    (0, common_1.Module)({
        imports: [core_integration_module_1.CoreIntegrationModule, tenancy_module_1.TenancyModule, inventory_module_1.InventoryModule, accounting_module_1.AccountingModule, catalog_module_1.CatalogModule],
        controllers: [sales_controller_1.SalesController, sales_return_controller_1.SalesReturnController],
        providers: [sales_return_service_1.SalesReturnService, sales_service_1.SalesService, marketplace_order_sync_scheduler_1.MarketplaceOrderSyncScheduler],
        exports: [sales_service_1.SalesService],
    })
], SalesModule);
//# sourceMappingURL=sales.module.js.map