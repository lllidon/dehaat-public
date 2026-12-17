import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CustomerRecord, CustomerSchema } from '../customer/infrastructure/persistence/customer.schema';
import { IdentityModule } from '../identity/identity.module';
import {
  OrderItemRecord, OrderItemSchema, OrderMetaRecord, OrderMetaSchema, OrderRecord, OrderSchema,
} from '../orders/infrastructure/persistence/order.schema';
import { ProductRecord, ProductSchema } from '../catalog/infrastructure/persistence/catalog.schema';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { ProductReviewRecord, ProductReviewSchema } from './infrastructure/persistence/product-review.schema';
import {
  CustomerProductReviewController, PanelProductReviewController, PublicProductReviewController,
} from './presentation/http/product-review.controller';
import { ProductReviewService } from './product-review.service';

@Module({
  imports: [
    IdentityModule,
    MongooseModule.forFeature([
      { name: ProductReviewRecord.name, schema: ProductReviewSchema },
      { name: OrderRecord.name, schema: OrderSchema },
      { name: OrderItemRecord.name, schema: OrderItemSchema },
      { name: OrderMetaRecord.name, schema: OrderMetaSchema },
      { name: CustomerRecord.name, schema: CustomerSchema },
      { name: ProductRecord.name, schema: ProductSchema },
    ]),
  ],
  controllers: [CustomerProductReviewController, PublicProductReviewController, PanelProductReviewController],
  providers: [ProductReviewService, PanelAccessGuard],
  exports: [ProductReviewService],
})
export class ProductReviewModule {}
