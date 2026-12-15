import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ServiceIntegrationGuard } from '../../integrations/service-integration.guard';
import { ProducerOfferService } from '../application/producer-offer.service';
import { ProducerShipmentHandoverDto } from './producer-offer.dto';

@ApiTags('Integration / Producer Inventory')
@ApiSecurity('service-integration')
@Controller('integration/producer-offers')
@UseGuards(ServiceIntegrationGuard)
export class ProducerOfferIntegrationController {
  constructor(private readonly producerOffers: ProducerOfferService) {}

  @Post('orders/:orderCode/shipment-handover')
  @ApiOperation({
    summary: 'Deduct reserved producer stock when Core Logistics confirms handover to the carrier.',
    description: 'The service verifies the canonical order shipment state with Core and idempotently converts each order-line reservation into a physical stock deduction.',
  })
  shipmentHandover(@Param('orderCode') orderCode: string, @Body() input: ProducerShipmentHandoverDto) {
    return this.producerOffers.confirmOrderHandover(input.organizationId, orderCode);
  }
}
