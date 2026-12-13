import { Module } from '@nestjs/common';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { AuthModule } from '../auth/auth.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { BusinessProducerProfileController } from './producer-profile.controller';

@Module({
  imports: [
    AuthModule,
    CoreIntegrationModule,
    TenancyModule,
  ],
  controllers: [BusinessProducerProfileController],
  // Guards are module-scoped in NestJS. Register them in the module that owns
  // the controller; tenant database infrastructure remains in TenancyModule.
  providers: [TenantAccessGuard, BusinessPermissionsGuard],
})
export class ProducerIntegrationModule {}
