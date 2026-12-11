import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  OrganizationMembershipRecord,
  OrganizationMembershipSchema,
  OrganizationRecord,
  OrganizationReviewRecord,
  OrganizationReviewSchema,
  OrganizationSchema,
  TenantRegistryRecord,
  TenantRegistrySchema,
} from './infrastructure/persistence/organization.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OrganizationRecord.name, schema: OrganizationSchema },
      { name: OrganizationMembershipRecord.name, schema: OrganizationMembershipSchema },
      { name: TenantRegistryRecord.name, schema: TenantRegistrySchema },
      { name: OrganizationReviewRecord.name, schema: OrganizationReviewSchema },
    ]),
  ],
  exports: [MongooseModule],
})
export class OrganizationModule {}
