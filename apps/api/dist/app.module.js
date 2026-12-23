"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const data_exchange_module_1 = require("./modules/data-exchange/data-exchange.module");
const notifications_module_1 = require("./modules/notifications/notifications.module");
const core_1 = require("@nestjs/core");
const config_1 = require("@nestjs/config");
const core_media_url_interceptor_1 = require("./common/core-media-url.interceptor");
const environment_1 = require("./config/environment");
const accounting_module_1 = require("./modules/accounting/accounting.module");
const auth_module_1 = require("./modules/auth/auth.module");
const audit_module_1 = require("./modules/audit/audit.module");
const business_profile_module_1 = require("./modules/business-profile/business-profile.module");
const branches_module_1 = require("./modules/branches/branches.module");
const users_module_1 = require("./modules/users/users.module");
const roles_module_1 = require("./modules/roles/roles.module");
const catalog_module_1 = require("./modules/catalog/catalog.module");
const core_integration_module_1 = require("./modules/core-integration/core-integration.module");
const service_integration_module_1 = require("./modules/service-integration/service-integration.module");
const producer_integration_module_1 = require("./modules/producer-integration/producer-integration.module");
const customers_module_1 = require("./modules/customers/customers.module");
const health_module_1 = require("./modules/health/health.module");
const integrations_module_1 = require("./modules/integrations/integrations.module");
const marketplace_module_1 = require("./modules/marketplace/marketplace.module");
const inventory_module_1 = require("./modules/inventory/inventory.module");
const procurement_module_1 = require("./modules/procurement/procurement.module");
const reports_module_1 = require("./modules/reports/reports.module");
const sales_module_1 = require("./modules/sales/sales.module");
const tax_module_1 = require("./modules/tax/tax.module");
const settings_module_1 = require("./modules/settings/settings.module");
const suppliers_module_1 = require("./modules/suppliers/suppliers.module");
const tenancy_module_1 = require("./modules/tenancy/tenancy.module");
const units_module_1 = require("./modules/units/units.module");
const warehouses_module_1 = require("./modules/warehouses/warehouses.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            data_exchange_module_1.DataExchangeModule,
            config_1.ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../../.env'], validate: environment_1.validateEnvironment }),
            core_integration_module_1.CoreIntegrationModule,
            service_integration_module_1.ServiceIntegrationModule,
            producer_integration_module_1.ProducerIntegrationModule,
            tenancy_module_1.TenancyModule,
            auth_module_1.AuthModule,
            health_module_1.HealthModule,
            business_profile_module_1.BusinessProfileModule,
            branches_module_1.BranchesModule,
            customers_module_1.CustomersModule,
            catalog_module_1.CatalogModule,
            units_module_1.UnitsModule,
            inventory_module_1.InventoryModule,
            warehouses_module_1.WarehousesModule,
            sales_module_1.SalesModule,
            notifications_module_1.NotificationsModule,
            accounting_module_1.AccountingModule,
            users_module_1.BusinessUsersModule,
            roles_module_1.BusinessRolesModule,
            suppliers_module_1.SuppliersModule,
            procurement_module_1.ProcurementModule,
            tax_module_1.TaxModule,
            settings_module_1.SettingsModule,
            audit_module_1.AuditModule,
            integrations_module_1.IntegrationsModule,
            marketplace_module_1.MarketplaceModule,
            reports_module_1.ReportsModule,
        ],
        providers: [{ provide: core_1.APP_INTERCEPTOR, useClass: core_media_url_interceptor_1.CoreMediaUrlInterceptor }],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map