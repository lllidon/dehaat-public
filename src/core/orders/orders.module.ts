import { ShippingService, ShippingPolicyController } from './shipping';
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
  OrderBranchAssignmentRecord,
  OrderBranchAssignmentSchema,
  OrderPaymentTransactionRecord,
  OrderPaymentTransactionSchema,
} from './infrastructure/persistence/order.schema';
import { OrderService } from './order.service';
import { OrderIntegrationController, PanelOrderController } from './presentation/http/order.controller';
import { CustomerWalletCheckoutController, CustomerOrderWalletPaymentController } from './presentation/http/customer-wallet-checkout.controller';
import { BranchNetworkModule } from '../branch-network/branch-network.module';
import { CustomerRecord, CustomerSchema } from '../customer/infrastructure/persistence/customer.schema';

@Module({
  imports: [
    IdentityModule,
    WalletModule,
    BranchNetworkModule,
    MongooseModule.forFeature([
      { name: OrderRecord.name, schema: OrderSchema },
      { name: OrderItemRecord.name, schema: OrderItemSchema },
      { name: OrderCounterRecord.name, schema: OrderCounterSchema },
      { name: OrderCreationJobRecord.name, schema: OrderCreationJobSchema },
      { name: OrderMetaRecord.name, schema: OrderMetaSchema },
      { name: OrderBranchAssignmentRecord.name, schema: OrderBranchAssignmentSchema },
      { name: OrderPaymentTransactionRecord.name, schema: OrderPaymentTransactionSchema },
      { name: CustomerRecord.name, schema: CustomerSchema },
    ]),
  ],
  controllers: [ShippingPolicyController, OrderIntegrationController, PanelOrderController, CustomerWalletCheckoutController, CustomerOrderWalletPaymentController],
  providers: [ShippingService, OrderService, PanelAccessGuard, CoreIntegrationGuard],
  exports: [OrderService, MongooseModule],
})
export class OrdersModule {}
