import { Module } from '@nestjs/common';
import { DataExchangeModule } from './modules/data-exchange/data-exchange.module';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/environment';
import { AccountingModule } from './modules/accounting/accounting.module';
import { AuthModule } from './modules/auth/auth.module';
import { AuditModule } from './modules/audit/audit.module';
import { BusinessProfileModule } from './modules/business-profile/business-profile.module';
import { BranchesModule } from './modules/branches/branches.module';
import { BusinessUsersModule } from './modules/users/users.module';
import { BusinessRolesModule } from './modules/roles/roles.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { CoreIntegrationModule } from './modules/core-integration/core-integration.module';
import { ServiceIntegrationModule } from './modules/service-integration/service-integration.module';
import { ProducerIntegrationModule } from './modules/producer-integration/producer-integration.module';
import { CustomersModule } from './modules/customers/customers.module';
import { HealthModule } from './modules/health/health.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { ProcurementModule } from './modules/procurement/procurement.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SalesModule } from './modules/sales/sales.module';
import { TaxModule } from './modules/tax/tax.module';
import { SettingsModule } from './modules/settings/settings.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { TenancyModule } from './modules/tenancy/tenancy.module';
import { UnitsModule } from './modules/units/units.module';
import { WarehousesModule } from './modules/warehouses/warehouses.module';

@Module({
  imports: [
    DataExchangeModule,
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../../.env'], validate: validateEnvironment }),
    CoreIntegrationModule,
    ServiceIntegrationModule,
    ProducerIntegrationModule,
    TenancyModule,
    AuthModule,
    HealthModule,
    BusinessProfileModule,
    BranchesModule,
    CustomersModule,
    CatalogModule,
    UnitsModule,
    InventoryModule,
    WarehousesModule,
    SalesModule,
    AccountingModule,
    BusinessUsersModule,
    BusinessRolesModule,
    SuppliersModule,
    ProcurementModule,
    TaxModule,
    SettingsModule,
    AuditModule,
    IntegrationsModule,
    ReportsModule,
  ],
})
export class AppModule {}
