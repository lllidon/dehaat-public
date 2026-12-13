import { Module } from '@nestjs/common';
import { ServiceIntegrationService } from './service-integration.service';
import { BusinessServiceRequestsController } from './service-integration.controller';

@Module({
  controllers: [BusinessServiceRequestsController],
  providers: [ServiceIntegrationService],
})
export class ServiceIntegrationModule {}
