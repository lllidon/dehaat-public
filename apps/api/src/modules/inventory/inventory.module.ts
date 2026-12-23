import { InventoryControlService } from './inventory-control.service';
import { AccountingModule } from '../accounting/accounting.module';
import { InventoryControlController } from './inventory-control.controller';
import { Module } from '@nestjs/common';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { MarketplaceSyncScheduler } from './marketplace-sync.scheduler';
import { BusinessOfferMarketplaceController } from './business-offer-marketplace.controller';

@Module({
  imports: [CoreIntegrationModule, TenancyModule, AccountingModule],
  controllers: [InventoryControlController, InventoryController, BusinessOfferMarketplaceController],
  providers: [InventoryControlService, InventoryService, MarketplaceSyncScheduler],
  exports: [InventoryService],
})
export class InventoryModule {}
