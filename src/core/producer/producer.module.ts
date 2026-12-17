import { MediaFileRecord, MediaFileSchema } from '../media/infrastructure/persistence/media-file.schema';
import { MediaModule } from '../media/media.module';
import { CatalogModule } from '../catalog/catalog.module';
import { MemberProducerCatalogRequestController, PanelProducerCatalogRequestController, ProducerCatalogRequestSchema } from './presentation/http/producer-catalog-request.controller';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module';
import { OrganizationModule } from '../organization/organization.module';
import { OrganizationRecord, OrganizationSchema, OrganizationMembershipRecord, OrganizationMembershipSchema } from '../organization/infrastructure/persistence/organization.schema';
import { ProducerProfileRecord, ProducerProfileSchema } from './infrastructure/persistence/producer-profile.schema';
import { ProducerProfileService } from './application/producer-profile.service';
import { MemberProducerProfileController, PanelProducerReviewController } from './presentation/http/producer.controller';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { CoreIntegrationGuard } from '../../platform/http/guards/core-integration.guard';
import { IntegrationProducerProfileController } from './presentation/http/integration-producer-profile.controller';

@Module({
  imports: [
    IdentityModule, OrganizationModule, CatalogModule, MediaModule,
    MongooseModule.forFeature([
      { name: ProducerProfileRecord.name, schema: ProducerProfileSchema },
      { name: 'ProducerCatalogRequest', schema: ProducerCatalogRequestSchema },
      { name: MediaFileRecord.name, schema: MediaFileSchema },
      { name: OrganizationRecord.name, schema: OrganizationSchema },
      { name: OrganizationMembershipRecord.name, schema: OrganizationMembershipSchema },
    ]),
  ],
  controllers: [MemberProducerProfileController, PanelProducerReviewController, IntegrationProducerProfileController, MemberProducerCatalogRequestController, PanelProducerCatalogRequestController],
  providers: [ProducerProfileService, PanelAccessGuard, CoreIntegrationGuard],
})
export class ProducerModule {}
