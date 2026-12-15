import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CoreIdentityModule } from '../core-identity/core-identity.module';
import { ProviderProfileRecord, ProviderProfileSchema, ServiceListingRecord, ServiceListingSchema } from './infrastructure/provider.schema';
import { ProviderService } from './application/provider.service';
import { MemberProviderController, ProviderAdminController, PublicServiceListingController } from './presentation/provider.controller';
import { ServiceProviderIntegrationController } from './presentation/service-provider-integration.controller';
import { ServiceIntegrationGuard } from '../integrations/service-integration.guard';

@Module({
  imports: [
    CoreIdentityModule,
    MongooseModule.forFeature([
      { name: ProviderProfileRecord.name, schema: ProviderProfileSchema },
      { name: ServiceListingRecord.name, schema: ServiceListingSchema },
    ]),
  ],
  controllers: [MemberProviderController, ProviderAdminController, ServiceProviderIntegrationController, PublicServiceListingController],
  providers: [ProviderService, ServiceIntegrationGuard],
  exports: [ProviderService, MongooseModule],
})
export class ProvidersModule {}
