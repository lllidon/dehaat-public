import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { NotificationsController } from './notifications.controller';

@Module({
  // Guards are instantiated in the module scope of the controller using them.
  // Import every module that owns their constructor dependencies and register
  // the guards here so TenantConnectionManager is resolvable in this scope.
  imports: [AuthModule, CoreIntegrationModule, TenancyModule],
  controllers: [NotificationsController],
  providers: [TenantAccessGuard, BusinessPermissionsGuard],
})
export class NotificationsModule {}
