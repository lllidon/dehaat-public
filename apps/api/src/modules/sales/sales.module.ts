import { SalesReturnService } from './sales-return.service';
import { SalesReturnController } from './sales-return.controller';
import { Module } from '@nestjs/common';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { AccountingModule } from '../accounting/accounting.module';
import { CatalogModule } from '../catalog/catalog.module';
import { InventoryModule } from '../inventory/inventory.module';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';
import { MarketplaceOrderSyncScheduler } from './marketplace-order-sync.scheduler';

@Module({
  imports: [CoreIntegrationModule, TenancyModule, InventoryModule, AccountingModule, CatalogModule],
  controllers: [SalesController, SalesReturnController],
  providers: [SalesReturnService, SalesService, MarketplaceOrderSyncScheduler],
  exports: [SalesService],
})
export class SalesModule {}
