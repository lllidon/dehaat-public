import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { NotificationsController } from './notifications.controller';

@Module({
  imports: [AuthModule, CoreIntegrationModule, TenancyModule],
  controllers: [NotificationsController],
  providers: [TenantAccessGuard, BusinessPermissionsGuard],
})
export class NotificationsModule {}
