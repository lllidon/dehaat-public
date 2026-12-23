"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountingModule = void 0;
const year_close_service_1 = require("./year-close.service");
const control_reports_service_1 = require("./control-reports.service");
const control_reports_controller_1 = require("./control-reports.controller");
const ledger_service_1 = require("./ledger.service");
const ledger_controller_1 = require("./ledger.controller");
const fiscal_year_service_1 = require("./fiscal-year.service");
const fiscal_year_controller_1 = require("./fiscal-year.controller");
const treasury_service_1 = require("./treasury.service");
const treasury_controller_1 = require("./treasury.controller");
const bank_service_1 = require("./bank.service");
const bank_controller_1 = require("./bank.controller");
const common_1 = require("@nestjs/common");
const core_integration_module_1 = require("../core-integration/core-integration.module");
const tenancy_module_1 = require("../tenancy/tenancy.module");
const accounting_controller_1 = require("./accounting.controller");
const accounting_service_1 = require("./accounting.service");
let AccountingModule = class AccountingModule {
};
exports.AccountingModule = AccountingModule;
exports.AccountingModule = AccountingModule = __decorate([
    (0, common_1.Module)({
        imports: [core_integration_module_1.CoreIntegrationModule, tenancy_module_1.TenancyModule],
        controllers: [control_reports_controller_1.ControlReportsController, ledger_controller_1.LedgerController, fiscal_year_controller_1.FiscalYearController, accounting_controller_1.AccountingController, treasury_controller_1.TreasuryController, bank_controller_1.BankController],
        providers: [year_close_service_1.YearCloseService, control_reports_service_1.ControlReportsService, ledger_service_1.LedgerService, fiscal_year_service_1.FiscalYearService, accounting_service_1.AccountingService, treasury_service_1.TreasuryService, bank_service_1.BankService],
        exports: [accounting_service_1.AccountingService, treasury_service_1.TreasuryService],
    })
], AccountingModule);
//# sourceMappingURL=accounting.module.js.map