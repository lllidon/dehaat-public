import { Module } from '@nestjs/common';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { BusinessProducerProfileController } from './producer-profile.controller';

@Module({
  imports: [CoreIntegrationModule],
  controllers: [BusinessProducerProfileController],
})
export class ProducerIntegrationModule {}
