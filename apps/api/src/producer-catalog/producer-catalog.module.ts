import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CoreIdentityModule } from '../core-identity/core-identity.module';
import { CoreCommerceClient } from '../core-commerce/core-commerce.client';
import { ServiceIntegrationGuard } from '../integrations/service-integration.guard';
import { ProducerOfferService } from './application/producer-offer.service';
import { ProducerProductOfferRecord, ProducerProductOfferSchema } from './infrastructure/producer-offer.schema';
import { ProducerPriceBatchRecord, ProducerPriceBatchSchema, ProducerStockMovementRecord, ProducerStockMovementSchema } from './infrastructure/producer-inventory.schema';
import { ProducerOfferController } from './presentation/producer-offer.controller';
import { ProducerOfferIntegrationController } from './presentation/producer-offer-integration.controller';
import { ProducerOfferMarketplaceController } from './presentation/producer-offer-marketplace.controller';

@Module({
  imports: [
    CoreIdentityModule,
    MongooseModule.forFeature([
      { name: ProducerProductOfferRecord.name, schema: ProducerProductOfferSchema },
      { name: ProducerStockMovementRecord.name, schema: ProducerStockMovementSchema },
      { name: ProducerPriceBatchRecord.name, schema: ProducerPriceBatchSchema },
    ]),
  ],
  controllers: [ProducerOfferController, ProducerOfferIntegrationController, ProducerOfferMarketplaceController],
  providers: [ProducerOfferService, CoreCommerceClient, ServiceIntegrationGuard],
  exports: [ProducerOfferService],
})
export class ProducerCatalogModule {}
