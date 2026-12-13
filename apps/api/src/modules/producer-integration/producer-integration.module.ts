import { Module } from '@nestjs/common';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { AuthModule } from '../auth/auth.module';
import { BusinessProducerProfileController } from './producer-profile.controller';

@Module({
  imports: [AuthModule, CoreIntegrationModule],
  controllers: [BusinessProducerProfileController],
})
export class ProducerIntegrationModule {}
