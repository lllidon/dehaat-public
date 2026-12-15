import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CoreIdentityModule } from '../core-identity/core-identity.module';
import { ProducerOfferService } from './application/producer-offer.service';
import { ProducerProductOfferRecord, ProducerProductOfferSchema } from './infrastructure/producer-offer.schema';
import { ProducerOfferController } from './presentation/producer-offer.controller';

@Module({
  imports: [
    CoreIdentityModule,
    MongooseModule.forFeature([
      { name: ProducerProductOfferRecord.name, schema: ProducerProductOfferSchema },
    ]),
  ],
  controllers: [ProducerOfferController],
  providers: [ProducerOfferService],
  exports: [ProducerOfferService],
})
export class ProducerCatalogModule {}
