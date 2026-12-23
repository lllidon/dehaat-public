import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { BusinessMarketplaceOffersService } from './business-marketplace-offers.service';
import { BusinessMarketplaceIntegrationGuard } from './business-marketplace-integration.guard';

@ApiTags('Integration / Marketplace Offers')
@ApiSecurity('service-integration')
@Controller('integration/marketplace/business-offers')
@UseGuards(BusinessMarketplaceIntegrationGuard)
export class BusinessMarketplaceIntegrationController {
  constructor(private readonly offers: BusinessMarketplaceOffersService) {}

  @Get()
  @ApiOperation({ summary: 'Search live business prices and available inventory across all active tenant databases.' })
  listAll() {
    return this.offers.listForCatalog();
  }

  @Get(':coreProductId')
  @ApiOperation({ summary: 'Search live business product prices and available inventory across active tenant databases.' })
  list(@Param('coreProductId') coreProductId: string) {
    return this.offers.listForCoreProduct(coreProductId);
  }
}
