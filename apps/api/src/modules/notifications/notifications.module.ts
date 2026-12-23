import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { NotificationsController } from './notifications.controller';

@Module({ imports: [AuthModule, CoreIntegrationModule], controllers: [NotificationsController] })
export class NotificationsModule {}
