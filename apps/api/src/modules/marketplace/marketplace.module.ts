import { Module } from '@nestjs/common';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { BusinessMarketplaceIntegrationController } from './business-marketplace-integration.controller';
import { BusinessMarketplaceIntegrationGuard } from './business-marketplace-integration.guard';
import { BusinessMarketplaceOffersService } from './business-marketplace-offers.service';

@Module({
  imports: [CoreIntegrationModule, TenancyModule],
  controllers: [BusinessMarketplaceIntegrationController],
  providers: [BusinessMarketplaceIntegrationGuard, BusinessMarketplaceOffersService],
})
export class MarketplaceModule {}
