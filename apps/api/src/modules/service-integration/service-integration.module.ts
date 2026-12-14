import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { BusinessServiceRequestsController } from './service-integration.controller';
import { ServiceIntegrationService } from './service-integration.service';

@Module({
  imports: [
    AuthModule,
    CoreIntegrationModule,
    TenancyModule,
  ],
  controllers: [BusinessServiceRequestsController],
  // Guards are module-scoped in NestJS. Register the guards used by this
  // controller here, and import the modules that provide their dependencies.
  providers: [ServiceIntegrationService, TenantAccessGuard, BusinessPermissionsGuard],
})
export class ServiceIntegrationModule {}
