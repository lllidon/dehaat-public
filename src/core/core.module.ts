import { Module } from '@nestjs/common';
import { CustomerModule } from './customer/customer.module';
import { HealthModule } from './health/health.module';
import { IdentityModule } from './identity/identity.module';
import { OrganizationModule } from './organization/organization.module';
import { CatalogModule } from './catalog/catalog.module';
import { GeographyModule } from './geography/geography.module';
import { AuditModule } from './audit/audit.module';
import { VisitorTrackingModule } from './visitor-tracking/visitor-tracking.module';
import { DirectoryModule } from './directory/directory.module';

@Module({
  imports: [
    HealthModule,
    IdentityModule,
    CustomerModule,
    OrganizationModule,
    CatalogModule,
    GeographyModule,
    AuditModule,
    VisitorTrackingModule,
    DirectoryModule,
  ],
})
export class CoreModule {}
