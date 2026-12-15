import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberAuthGuard, ServiceMemberRequest } from '../../core-identity/member-auth.guard';
import { ProducerOfferService } from '../application/producer-offer.service';
import { ProducerOfferScopeDto, SaveProducerOfferDto } from './producer-offer.dto';

@ApiTags('Producer Workspace / Products')
@ApiBearerAuth('bearer')
@Controller('producer-offers/me')
@UseGuards(MemberAuthGuard)
export class ProducerOfferController {
  constructor(private readonly producerOffers: ProducerOfferService) {}

  @Get('catalog')
  @ApiOperation({ summary: 'Get Core products within the authenticated producer approved categories.' })
  @ApiForbiddenResponse({ description: 'The producer role or approved product categories are unavailable.' })
  catalog(@Req() request: ServiceMemberRequest, @Query() query: ProducerOfferScopeDto) {
    return this.producerOffers.getCatalog(request.member.sub, query.organizationId);
  }

  @Get()
  @ApiOperation({ summary: 'List the authenticated producer product offers and inventory.' })
  @ApiForbiddenResponse({ description: 'The producer role is not approved for this organization.' })
  list(@Req() request: ServiceMemberRequest, @Query() query: ProducerOfferScopeDto) {
    return this.producerOffers.list(request.member.sub, query.organizationId);
  }

  @Post()
  @ApiOperation({ summary: 'Create or update a producer product price and physical stock.' })
  @ApiForbiddenResponse({ description: 'The product is outside the approved producer categories.' })
  save(@Req() request: ServiceMemberRequest, @Body() input: SaveProducerOfferDto) {
    return this.producerOffers.save(request.member.sub, input);
  }
}
