import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CoreIdentityModule } from '../core-identity/core-identity.module';
import { ServiceIntegrationGuard } from '../integrations/service-integration.guard';
import { ProducerOfferService } from './application/producer-offer.service';
import { ProducerProductOfferRecord, ProducerProductOfferSchema } from './infrastructure/producer-offer.schema';
import { ProducerOfferController } from './presentation/producer-offer.controller';
import { ProducerOfferMarketplaceController } from './presentation/producer-offer-marketplace.controller';

@Module({
  imports: [
    CoreIdentityModule,
    MongooseModule.forFeature([
      { name: ProducerProductOfferRecord.name, schema: ProducerProductOfferSchema },
    ]),
  ],
  controllers: [ProducerOfferController, ProducerOfferMarketplaceController],
  providers: [ProducerOfferService, ServiceIntegrationGuard],
  exports: [ProducerOfferService],
})
export class ProducerCatalogModule {}
