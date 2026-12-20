import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module';
import { OrdersModule } from '../orders/orders.module';
import { WalletModule } from '../wallet/wallet.module';
import { DriverSettlementService } from './driver-settlement.service';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { CoreIntegrationGuard } from '../../platform/http/guards/core-integration.guard';
import {
  LogisticsDriverRecord,
  LogisticsDriverSchema,
  LogisticsRequestRecord,
  LogisticsRequestSchema,
  LogisticsTripRecord,
  LogisticsTripSchema,
  LogisticsVehicleRecord,
  LogisticsVehicleSchema,
} from './infrastructure/persistence/logistics.schema';
import { LogisticsController, LogisticsIntegrationController } from './presentation/http/logistics.controller';
import { DispatchService } from './dispatch.service';
import { DispatchController, CustomerDeliveryCodeController } from './presentation/http/dispatch.controller';
import { LogisticsService } from './logistics.service';
import { ServiceInventoryClient } from './service-inventory.client';

@Module({
  imports: [
    IdentityModule,
    OrdersModule,
    WalletModule,
    MongooseModule.forFeature([
      { name: LogisticsDriverRecord.name, schema: LogisticsDriverSchema },
      { name: LogisticsVehicleRecord.name, schema: LogisticsVehicleSchema },
      { name: LogisticsRequestRecord.name, schema: LogisticsRequestSchema },
      { name: LogisticsTripRecord.name, schema: LogisticsTripSchema },
    ]),
  ],
  controllers: [LogisticsController, LogisticsIntegrationController, DispatchController, CustomerDeliveryCodeController],
  providers: [PanelAccessGuard, CoreIntegrationGuard, LogisticsService, ServiceInventoryClient, DispatchService, DriverSettlementService],
  exports: [LogisticsService, MongooseModule],
})
export class LogisticsModule {}

