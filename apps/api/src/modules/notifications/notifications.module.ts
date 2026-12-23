import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { NotificationsController } from './notifications.controller';

@Module({
  // Reuse the guards exported by AuthModule. Registering another local
  // TenantAccessGuard here creates a provider in this module's DI scope,
  // where its TenancyModule dependencies are not guaranteed to be visible.
  imports: [AuthModule, CoreIntegrationModule],
  controllers: [NotificationsController],
})
export class NotificationsModule {}
