"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProcurementModule = void 0;
const purchase_return_controller_1 = require("./purchase-return.controller");
const purchase_return_service_1 = require("./purchase-return.service");
const accounting_module_1 = require("../accounting/accounting.module");
const common_1 = require("@nestjs/common");
const core_integration_module_1 = require("../core-integration/core-integration.module");
const tenancy_module_1 = require("../tenancy/tenancy.module");
const inventory_module_1 = require("../inventory/inventory.module");
const procurement_controller_1 = require("./procurement.controller");
const procurement_service_1 = require("./procurement.service");
let ProcurementModule = class ProcurementModule {
};
exports.ProcurementModule = ProcurementModule;
exports.ProcurementModule = ProcurementModule = __decorate([
    (0, common_1.Module)({
        imports: [accounting_module_1.AccountingModule, core_integration_module_1.CoreIntegrationModule, tenancy_module_1.TenancyModule, inventory_module_1.InventoryModule],
        controllers: [procurement_controller_1.ProcurementController, purchase_return_controller_1.PurchaseReturnController],
        providers: [procurement_service_1.ProcurementService, purchase_return_service_1.PurchaseReturnService],
        exports: [procurement_service_1.ProcurementService],
    })
], ProcurementModule);
//# sourceMappingURL=procurement.module.js.map