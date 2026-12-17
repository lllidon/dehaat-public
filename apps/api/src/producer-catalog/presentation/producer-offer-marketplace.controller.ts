import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ServiceIntegrationGuard } from '../../integrations/service-integration.guard';
import { ProducerOfferService } from '../application/producer-offer.service';

@ApiTags('Integration / Marketplace Producer Offers')
@ApiSecurity('service-integration')
@Controller('integration/marketplace/producer-offers')
@UseGuards(ServiceIntegrationGuard)
export class ProducerOfferMarketplaceController {
  constructor(private readonly offers: ProducerOfferService) {}

  @Get()
  @ApiOperation({ summary: 'List active producer prices and available inventory across Core products.' })
  listAll() {
    return this.offers.listPublicOffers();
  }

  @Get(':coreProductId')
  @ApiOperation({ summary: 'List active producer prices and available inventory for a Core product.' })
  list(@Param('coreProductId') coreProductId: string) {
    return this.offers.listPublicOffers(coreProductId);
  }
}
