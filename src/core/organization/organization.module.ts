import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module';
import { MemberAccessGuard } from '../identity/presentation/http/guards/member-access.guard';
import { CoreIntegrationGuard } from '../../platform/http/guards/core-integration.guard';
import {
  OrganizationMembershipRecord, OrganizationMembershipSchema, OrganizationRecord, OrganizationReviewRecord,
  OrganizationReviewSchema, OrganizationSchema, TenantRegistryRecord, TenantRegistrySchema,
} from './infrastructure/persistence/organization.schema';
import { OrganizationApplicationIntegrationController, OrganizationReviewController } from './presentation/http/organization-review.controller';
import { MemberOrganizationsController } from './presentation/http/member-organizations.controller';
import { BusinessTenantIntegrationController } from './presentation/http/business-tenant-integration.controller';

@Module({
  imports: [
    IdentityModule,
    MongooseModule.forFeature([
      { name: OrganizationRecord.name, schema: OrganizationSchema },
      { name: OrganizationMembershipRecord.name, schema: OrganizationMembershipSchema },
      { name: TenantRegistryRecord.name, schema: TenantRegistrySchema },
      { name: OrganizationReviewRecord.name, schema: OrganizationReviewSchema },
    ]),
  ],
  controllers: [OrganizationReviewController, OrganizationApplicationIntegrationController, MemberOrganizationsController, BusinessTenantIntegrationController],
  providers: [MemberAccessGuard, CoreIntegrationGuard],
  exports: [MongooseModule],
})
export class OrganizationModule {}
