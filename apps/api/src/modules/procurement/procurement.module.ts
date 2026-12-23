import { PurchaseReturnController } from './purchase-return.controller';
import { PurchaseReturnService } from './purchase-return.service';
import { AccountingModule } from '../accounting/accounting.module';
import { Module } from '@nestjs/common';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ProcurementController } from './procurement.controller';
import { ProcurementService } from './procurement.service';

@Module({
  imports: [AccountingModule, CoreIntegrationModule, TenancyModule, InventoryModule],
  controllers: [ProcurementController, PurchaseReturnController],
  providers: [ProcurementService, PurchaseReturnService],
  exports: [ProcurementService],
})
export class ProcurementModule {}
