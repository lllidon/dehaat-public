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
    IdentityModule, OrganizationModule,
    MongooseModule.forFeature([
      { name: ProducerProfileRecord.name, schema: ProducerProfileSchema },
      { name: OrganizationRecord.name, schema: OrganizationSchema },
      { name: OrganizationMembershipRecord.name, schema: OrganizationMembershipSchema },
    ]),
  ],
  controllers: [MemberProducerProfileController, PanelProducerReviewController, IntegrationProducerProfileController],
  providers: [ProducerProfileService, PanelAccessGuard, CoreIntegrationGuard],
})
export class ProducerModule {}
