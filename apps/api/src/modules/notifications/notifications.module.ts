import { Module } from '@nestjs/common';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { NotificationsController } from './notifications.controller';

@Module({ imports: [CoreIntegrationModule, TenancyModule], controllers: [NotificationsController] })
export class NotificationsModule {}
