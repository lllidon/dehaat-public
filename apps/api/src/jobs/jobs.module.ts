import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CoreIdentityModule } from '../core-identity/core-identity.module';
import { ProvidersModule } from '../providers/providers.module';
import { ProviderProfileRecord, ProviderProfileSchema } from '../providers/infrastructure/provider.schema';
import { ServiceIntegrationGuard } from '../integrations/service-integration.guard';
import { ServiceAssignmentRecord, ServiceAssignmentSchema, ServiceRequestRecord, ServiceRequestSchema } from './infrastructure/service-job.schema';
import { JobsService } from './application/jobs.service';
import { JobsController } from './presentation/jobs.controller';
import { ServiceRequestIntegrationController } from './presentation/service-integration.controller';

@Module({
  imports: [
    CoreIdentityModule, ProvidersModule,
    MongooseModule.forFeature([
      { name: ServiceRequestRecord.name, schema: ServiceRequestSchema },
      { name: ServiceAssignmentRecord.name, schema: ServiceAssignmentSchema },
      { name: ProviderProfileRecord.name, schema: ProviderProfileSchema },
    ]),
  ],
  controllers: [JobsController, ServiceRequestIntegrationController],
  providers: [JobsService, ServiceIntegrationGuard],
  exports: [JobsService],
})
export class JobsModule {}
