import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberAuthGuard, ServiceMemberRequest } from '../../core-identity/member-auth.guard';
import { ProducerOfferService } from '../application/producer-offer.service';
import {
  ApplyProducerPriceMultiplierDto,
  CreateProducerStockMovementDto,
  ProducerInventoryHistoryQueryDto,
  ProducerOfferScopeDto,
  ProducerWalletWithdrawalDto,
  SaveProducerOfferDto,
  UpdateProducerOrderStatusDto,
} from './producer-offer.dto';

@ApiTags('Producer Workspace / Products, Orders, Inventory & Finance')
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
  @ApiOperation({ summary: 'Create a producer offer or update its price. Existing stock changes must use inventory movement endpoints.' })
  @ApiForbiddenResponse({ description: 'The product is outside the approved producer categories.' })
  save(@Req() request: ServiceMemberRequest, @Body() input: SaveProducerOfferDto) {
    return this.producerOffers.save(request.member.sub, input);
  }

  @Get('orders')
  @ApiOperation({ summary: 'List canonical marketplace orders received by the authenticated producer organization.' })
  orders(@Req() request: ServiceMemberRequest, @Query() query: ProducerOfferScopeDto) {
    return this.producerOffers.listOrders(request.member.sub, query.organizationId);
  }

  @Get('orders/:orderCode')
  @ApiOperation({ summary: 'Get a seller-scoped order with its line items and lifecycle event history.' })
  order(
    @Req() request: ServiceMemberRequest,
    @Query() query: ProducerOfferScopeDto,
    @Param('orderCode') orderCode: string,
  ) {
    return this.producerOffers.getOrder(request.member.sub, query.organizationId, orderCode);
  }

  @Post('orders/:orderCode/status')
  @ApiOperation({ summary: 'Accept, reject, prepare or mark a seller order ready for dispatch. Initial acceptance reserves stock.' })
  updateOrderStatus(
    @Req() request: ServiceMemberRequest,
    @Param('orderCode') orderCode: string,
    @Body() input: UpdateProducerOrderStatusDto,
  ) {
    return this.producerOffers.updateOrderStatus(request.member.sub, orderCode, input);
  }

  @Get('inventory/movements')
  @ApiOperation({ summary: 'List the immutable producer inventory movement history.' })
  inventoryMovements(@Req() request: ServiceMemberRequest, @Query() query: ProducerInventoryHistoryQueryDto) {
    return this.producerOffers.listInventoryMovements(request.member.sub, query);
  }

  @Post('inventory/movements')
  @ApiOperation({ summary: 'Record a stock receipt, return, adjustment or damage movement with idempotency and audit history.' })
  createInventoryMovement(@Req() request: ServiceMemberRequest, @Body() input: CreateProducerStockMovementDto) {
    return this.producerOffers.applyStockMovement(request.member.sub, input);
  }

  @Post('prices/multiplier')
  @ApiOperation({ summary: 'Apply an idempotent multiplier to every active producer offer price. Prices are rounded up to whole rials.' })
  applyPriceMultiplier(@Req() request: ServiceMemberRequest, @Body() input: ApplyProducerPriceMultiplierDto) {
    return this.producerOffers.applyPriceMultiplier(request.member.sub, input);
  }

  @Get('prices/batches')
  @ApiOperation({ summary: 'List recent completed bulk price changes for the producer organization.' })
  priceBatches(@Req() request: ServiceMemberRequest, @Query() query: ProducerOfferScopeDto) {
    return this.producerOffers.listPriceBatches(request.member.sub, query.organizationId);
  }

  @Get('wallet')
  @ApiOperation({ summary: 'Get or provision the organization KARSA wallet snapshot.' })
  wallet(@Req() request: ServiceMemberRequest, @Query() query: ProducerOfferScopeDto) {
    return this.producerOffers.getWallet(request.member.sub, query.organizationId);
  }

  @Get('wallet/transactions')
  @ApiOperation({ summary: 'Get the organization wallet snapshot and its latest immutable statement entries.' })
  walletTransactions(@Req() request: ServiceMemberRequest, @Query() query: ProducerOfferScopeDto) {
    return this.producerOffers.getWalletTransactions(request.member.sub, query.organizationId);
  }

  @Post('wallet/withdrawals')
  @ApiOperation({ summary: 'Request a wallet withdrawal. The amount is reserved and awaits finance review.' })
  walletWithdrawal(@Req() request: ServiceMemberRequest, @Body() input: ProducerWalletWithdrawalDto) {
    return this.producerOffers.requestWalletWithdrawal(request.member.sub, input);
  }
}
