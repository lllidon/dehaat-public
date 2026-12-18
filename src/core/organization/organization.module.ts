import { GeographyModule } from '../geography/geography.module';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module';
import { CatalogModule } from '../catalog/catalog.module';
import { MemberAccessGuard } from '../identity/presentation/http/guards/member-access.guard';
import { CoreIntegrationGuard } from '../../platform/http/guards/core-integration.guard';
import {
  OrganizationMembershipRecord, OrganizationMembershipSchema, OrganizationRecord, OrganizationReviewRecord,
  OrganizationReviewSchema, OrganizationSchema, TenantRegistryRecord, TenantRegistrySchema,
} from './infrastructure/persistence/organization.schema';
import { OrganizationApplicationIntegrationController, OrganizationReviewController } from './presentation/http/organization-review.controller';
import { MemberOrganizationsController } from './presentation/http/member-organizations.controller';
import { AccountUpgradeRequestRecord, AccountUpgradeRequestSchema } from './infrastructure/persistence/account-upgrade.schema';
import { AccountUpgradeService } from './application/account-upgrade.service';
import { BusinessTenantProvisioningService } from './application/business-tenant-provisioning.service';
import { AccountUpgradeDocumentStorage } from './application/account-upgrade-document.storage';
import { CustomerAccountUpgradeController } from './presentation/http/account-upgrade.controller';
import { PanelAccountUpgradeController } from './presentation/http/account-upgrade-admin.controller';
import { AccountUpgradeIntegrationController } from './presentation/http/account-upgrade-integration.controller';
import { RoleRecord, RoleSchema, CustomerRoleRecord, CustomerRoleSchema } from '../identity/infrastructure/persistence/iam.schema';
import { CapabilityGrantRecord, CapabilityGrantSchema, MemberAccountRecord, MemberAccountSchema } from '../identity/infrastructure/persistence/member-identity.schema';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { BusinessTenantIntegrationController } from './presentation/http/business-tenant-integration.controller';

@Module({
  imports: [
    GeographyModule,
    IdentityModule,
    CatalogModule,
    MongooseModule.forFeature([
      { name: OrganizationRecord.name, schema: OrganizationSchema },
      { name: OrganizationMembershipRecord.name, schema: OrganizationMembershipSchema },
      { name: TenantRegistryRecord.name, schema: TenantRegistrySchema },
      { name: OrganizationReviewRecord.name, schema: OrganizationReviewSchema },
      { name: AccountUpgradeRequestRecord.name, schema: AccountUpgradeRequestSchema },
      { name: RoleRecord.name, schema: RoleSchema },
      { name: CustomerRoleRecord.name, schema: CustomerRoleSchema },
      { name: CapabilityGrantRecord.name, schema: CapabilityGrantSchema },
      { name: MemberAccountRecord.name, schema: MemberAccountSchema },
    ]),
  ],
  controllers: [OrganizationReviewController, OrganizationApplicationIntegrationController, MemberOrganizationsController, BusinessTenantIntegrationController, CustomerAccountUpgradeController, PanelAccountUpgradeController, AccountUpgradeIntegrationController],
  providers: [MemberAccessGuard, PanelAccessGuard, CoreIntegrationGuard, AccountUpgradeService, AccountUpgradeDocumentStorage, BusinessTenantProvisioningService],
  exports: [MongooseModule, AccountUpgradeService],
})
export class OrganizationModule {}
