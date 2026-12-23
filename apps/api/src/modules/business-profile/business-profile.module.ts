import { StorefrontSnapshotService } from './storefront-snapshot.service';
import { StorefrontController } from './storefront.controller';
import { Module } from '@nestjs/common';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { BusinessProfileController } from './business-profile.controller';
import { BusinessProfileService } from './business-profile.service';

@Module({
  imports: [CoreIntegrationModule, TenancyModule],
  controllers: [BusinessProfileController, StorefrontController],
  providers: [BusinessProfileService, StorefrontSnapshotService],
  exports: [BusinessProfileService],
})
export class BusinessProfileModule {}
