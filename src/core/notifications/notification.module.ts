import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CoreIntegrationGuard } from '../../platform/http/guards/core-integration.guard';
import { IdentityModule } from '../identity/identity.module';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { OrderRecord, OrderSchema, OrderMetaRecord, OrderMetaSchema, OrderPaymentTransactionRecord, OrderPaymentTransactionSchema } from '../orders/infrastructure/persistence/order.schema';
import { AccountUpgradeRequestRecord, AccountUpgradeRequestSchema } from '../organization/infrastructure/persistence/account-upgrade.schema';
import { ProductReviewRecord, ProductReviewSchema } from '../product-review/infrastructure/persistence/product-review.schema';
import { ProducerCatalogRequestSchema } from '../producer/presentation/http/producer-catalog-request.controller';
import { ProducerProfileRecord, ProducerProfileSchema } from '../producer/infrastructure/persistence/producer-profile.schema';
import { AdminNotificationController, BusinessNotificationIntegrationController, CustomerNotificationController } from './notification.controller';
import { NotificationProjector } from './notification-projector.service';
import { NotificationService } from './notification.service';
import { NotificationActivationSchema, NotificationPreferenceSchema, NotificationSchema } from './notification.schema';

@Module({
  imports: [IdentityModule, MongooseModule.forFeature([
    { name: 'Notification', schema: NotificationSchema },
    { name: 'NotificationPreference', schema: NotificationPreferenceSchema },
    { name: 'NotificationActivation', schema: NotificationActivationSchema },
    { name: OrderRecord.name, schema: OrderSchema },
    { name: OrderMetaRecord.name, schema: OrderMetaSchema },
    { name: OrderPaymentTransactionRecord.name, schema: OrderPaymentTransactionSchema },
    { name: AccountUpgradeRequestRecord.name, schema: AccountUpgradeRequestSchema },
    { name: ProductReviewRecord.name, schema: ProductReviewSchema },
    { name: 'ProducerCatalogRequest', schema: ProducerCatalogRequestSchema },
    { name: ProducerProfileRecord.name, schema: ProducerProfileSchema },
  ])],
  controllers: [AdminNotificationController, BusinessNotificationIntegrationController, CustomerNotificationController],
  providers: [NotificationService, NotificationProjector, CoreIntegrationGuard, PanelAccessGuard],
})
export class NotificationModule {}
