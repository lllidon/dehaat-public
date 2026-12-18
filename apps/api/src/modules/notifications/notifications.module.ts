import { Module } from '@nestjs/common';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { NotificationsController } from './notifications.controller';

@Module({ imports: [CoreIntegrationModule], controllers: [NotificationsController] })
export class NotificationsModule {}
