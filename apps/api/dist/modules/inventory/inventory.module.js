"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryModule = void 0;
const inventory_control_service_1 = require("./inventory-control.service");
const accounting_module_1 = require("../accounting/accounting.module");
const inventory_control_controller_1 = require("./inventory-control.controller");
const common_1 = require("@nestjs/common");
const core_integration_module_1 = require("../core-integration/core-integration.module");
const tenancy_module_1 = require("../tenancy/tenancy.module");
const inventory_controller_1 = require("./inventory.controller");
const inventory_service_1 = require("./inventory.service");
const marketplace_sync_scheduler_1 = require("./marketplace-sync.scheduler");
const business_offer_marketplace_controller_1 = require("./business-offer-marketplace.controller");
let InventoryModule = class InventoryModule {
};
exports.InventoryModule = InventoryModule;
exports.InventoryModule = InventoryModule = __decorate([
    (0, common_1.Module)({
        imports: [core_integration_module_1.CoreIntegrationModule, tenancy_module_1.TenancyModule, accounting_module_1.AccountingModule],
        controllers: [inventory_control_controller_1.InventoryControlController, inventory_controller_1.InventoryController, business_offer_marketplace_controller_1.BusinessOfferMarketplaceController],
        providers: [inventory_control_service_1.InventoryControlService, inventory_service_1.InventoryService, marketplace_sync_scheduler_1.MarketplaceSyncScheduler],
        exports: [inventory_service_1.InventoryService],
    })
], InventoryModule);
//# sourceMappingURL=inventory.module.js.map