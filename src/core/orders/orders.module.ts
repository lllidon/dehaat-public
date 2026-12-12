import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module';
import { WalletModule } from '../wallet/wallet.module';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { CoreIntegrationGuard } from '../../platform/http/guards/core-integration.guard';
import {
  OrderCounterRecord,
  OrderCreationJobRecord,
  OrderCreationJobSchema,
  OrderCounterSchema,
  OrderItemRecord,
  OrderItemSchema,
  OrderMetaRecord,
  OrderMetaSchema,
  OrderRecord,
  OrderSchema,
} from './infrastructure/persistence/order.schema';
import { OrderService } from './order.service';
import { OrderIntegrationController, PanelOrderController } from './presentation/http/order.controller';

@Module({
  imports: [
    IdentityModule,
    WalletModule,
    MongooseModule.forFeature([
      { name: OrderRecord.name, schema: OrderSchema },
      { name: OrderItemRecord.name, schema: OrderItemSchema },
      { name: OrderCounterRecord.name, schema: OrderCounterSchema },
      { name: OrderCreationJobRecord.name, schema: OrderCreationJobSchema },
      { name: OrderMetaRecord.name, schema: OrderMetaSchema },
    ]),
  ],
  controllers: [OrderIntegrationController, PanelOrderController],
  providers: [OrderService, PanelAccessGuard, CoreIntegrationGuard],
  exports: [OrderService, MongooseModule],
})
export class OrdersModule {}
