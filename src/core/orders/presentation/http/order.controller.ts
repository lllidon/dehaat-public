import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { CoreIntegrationGuard } from '../../../../platform/http/guards/core-integration.guard';
import { OrderService } from '../../order.service';
import { OrderRecord } from '../../infrastructure/persistence/order.schema';
import { CustomerRecord } from '../../../customer/infrastructure/persistence/customer.schema';
import { AssignOrderBranchDto, AttachBusinessOrderReferenceDto, CreateOrderDto, CreateOrderMetaEventDto, CreateOrderPaymentTransactionDto, ReviewOrderPaymentTransactionDto, UpdateSellerOrderStatusDto } from './dto/order.dto';
import { OrderMetaScope, OrderSourceSystem, OrderStatus } from '../../domain/order.enums';

@ApiTags('Integration / Marketplace Orders')
@UseGuards(CoreIntegrationGuard)
@Controller('integration/orders')
export class OrderIntegrationController {
  constructor(private readonly service: OrderService) {}

  @Get('seller/:organizationId')
  @ApiOperation({ summary: 'List marketplace orders belonging to a seller organization for its trusted service workspace.' })
  listSellerOrders(
    @Param('organizationId') organizationId: string,
    @Query('limit') limit = '50',
    @Query('skip') skip = '0',
  ) {
    return this.service.listSellerOrders(organizationId, Number(limit), Number(skip));
  }

  @Get('seller/:organizationId/:orderCode')
  @ApiOperation({ summary: 'Get a seller-scoped order, lines, status and event history.' })
  getSellerOrder(
    @Param('organizationId') organizationId: string,
    @Param('orderCode') orderCode: string,
  ) {
    return this.service.getSellerOrderDetail(orderCode, organizationId);
  }

  @Post('seller/:organizationId/:orderCode/status')
  @ApiOperation({ summary: 'Apply an audited seller-side order transition. Only acceptance, rejection, preparation and ready-for-dispatch are allowed.' })
  updateSellerOrderStatus(
    @Param('organizationId') organizationId: string,
    @Param('orderCode') orderCode: string,
    @Body() input: UpdateSellerOrderStatusDto,
  ) {
    return this.service.updateSellerOrderStatus(orderCode, organizationId, input);
  }

  @Post()
  @ApiOperation({
    summary: 'Create a canonical Dehaat marketplace order with immutable item snapshots and a monthly Jalali order code.',
  })
  create(@Body() body: CreateOrderDto) {
    if (body.sourceSystem === OrderSourceSystem.CORE_PANEL) {
      throw new BadRequestException('core-panel cannot be used as an integration source.');
    }
    return this.service.createOrder(body);
  }

  @Post(':orderCode/business-reference')
  @ApiOperation({ summary: 'Attach a Business tenant local order code to an existing cross-channel Dehaat order.' })
  attachBusinessReference(@Param('orderCode') orderCode: string, @Body() body: AttachBusinessOrderReferenceDto) {
    return this.service.attachBusinessReference(orderCode, body);
  }

  @Post(':orderCode/meta/events')
  @ApiOperation({
    summary: 'Append an idempotent order, payment, fulfillment, shipment or refund status event.',
  })
  applyEvent(@Param('orderCode') orderCode: string, @Body() body: CreateOrderMetaEventDto) {
    if (!body.sourceSystem || body.sourceSystem === OrderSourceSystem.CORE_PANEL) {
      throw new BadRequestException('A trusted integration sourceSystem is required for order events.');
    }
    return this.service.applyMetaEvent(orderCode, body, { actorType: 'service' });
  }
}

@ApiTags('Panel / Marketplace Orders')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN, PlatformRole.CUSTOMER_MANAGER, PlatformRole.ZONE_MANAGER, PlatformRole.BRANCH_MANAGER, PlatformRole.BRANCH_STAFF)
@Controller('panel/orders')
export class PanelOrderController {
  constructor(private readonly service: OrderService, @InjectModel(OrderRecord.name) private readonly orders: Model<OrderRecord>, @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>) {}

  private isGlobal(user: PanelRequest['user']) { return user.roles.includes(PlatformRole.PLATFORM_ADMIN) || user.roles.includes(PlatformRole.CUSTOMER_MANAGER); }
  private async scope(user: PanelRequest['user']) {
    const zoneIds = [...new Set(user.assignments.filter(item => item.roleCode === 'zone_manager').map(item => item.zoneId))];
    const branchIds = [...new Set(user.assignments.filter(item => item.branchId).map(item => item.branchId as string))];
    if (!this.isGlobal(user) && !zoneIds.length && !branchIds.length) throw new ForbiddenException('No active zone or branch assignment is available for this account.');
    const buyers = zoneIds.length ? await this.customers.find({ zoneId: { $in: zoneIds } }).select('_id').lean().exec() : [];
    const buyerIds = buyers.map((buyer: any) => String(buyer._id));
    return { zoneIds, branchIds, buyerIds };
  }
  private async assertOrderScope(orderCode: string, user: PanelRequest['user']) {
    if (this.isGlobal(user)) return;
    const scope = await this.scope(user);
    const clauses: Record<string, any>[] = [];
    if (scope.zoneIds.length) clauses.push({ zoneId: { $in: scope.zoneIds } });
    if (scope.branchIds.length) clauses.push({ branchId: { $in: scope.branchIds } });
    if (scope.buyerIds.length) clauses.push({ buyerId: { $in: scope.buyerIds } });
    const exists = await this.orders.exists({ orderCode, $or: clauses });
    if (!exists) throw new NotFoundException('Order not found.');
  }

  @Get()
  @RequireAccess('order.read')
  @ApiOperation({ summary: 'Search canonical marketplace orders and current status projections.' })
  async list(@Query() query: Record<string, any>, @Req() request: PanelRequest) {
    if (this.isGlobal(request.user)) return this.service.listOrders(query);
    const scope = await this.scope(request.user);
    return this.service.listOrders({ ...query, zoneIds: scope.zoneIds, branchIds: scope.branchIds, buyerIds: scope.buyerIds });
  }

  @Get(':orderCode')
  @RequireAccess('order.read')
  @ApiOperation({ summary: 'Get an order with all immutable line items and current metadata status.' })
  async detail(@Param('orderCode') orderCode: string, @Req() request: PanelRequest) {
    await this.assertOrderScope(orderCode, request.user);
    return this.service.getOrderDetail(orderCode);
  }

  @Get(':orderCode/items')
  @RequireAccess('order.read')
  @ApiOperation({ summary: 'List the separately stored order line items.' })
  async items(@Param('orderCode') orderCode: string, @Req() request: PanelRequest) {
    await this.assertOrderScope(orderCode, request.user);
    return this.service.listOrderItems(orderCode);
  }

  @Get(':orderCode/meta')
  @RequireAccess('order.read')
  @ApiOperation({ summary: 'Get current order, payment, fulfillment, shipment and refund status.' })
  async meta(@Param('orderCode') orderCode: string, @Req() request: PanelRequest) {
    await this.assertOrderScope(orderCode, request.user);
    return this.service.getOrderMeta(orderCode);
  }

  @Get(':orderCode/meta/events')
  @RequireAccess('order.read')
  @ApiOperation({ summary: 'Get the append-only order lifecycle and audit event history.' })
  async events(@Param('orderCode') orderCode: string, @Req() request: PanelRequest, @Query('limit') limit = '100') {
    await this.assertOrderScope(orderCode, request.user);
    return this.service.listOrderEvents(orderCode, Number(limit));
  }

  @Get(':orderCode/financial')
  @RequireAccess('order.financial.read')
  @ApiOperation({ summary: 'Trace Wallet financial documents linked to this Dehaat order code.' })
  async financial(@Param('orderCode') orderCode: string, @Req() request: PanelRequest) {
    await this.assertOrderScope(orderCode, request.user);
    return this.service.financialDocuments(orderCode);
  }



  @Post(':orderCode/producer-settlement/retry')
  @RequireAccess('order.payment.review')
  @ApiOperation({ summary: 'Reconcile and idempotently settle a verified delivered producer sale, including historical orders.' })
  async retryProducerSettlement(@Param('orderCode') orderCode: string, @Req() request: PanelRequest) {
    if (!request.user.roles.includes(PlatformRole.PLATFORM_ADMIN)) throw new ForbiddenException('Platform admin access is required.');
    return this.service.settleDeliveredProducerOrder(orderCode, { actorType: 'user', actorId: request.user.userId });
  }

  @Get(':orderCode/payments')
  @RequireAccess('order.financial.read')
  @ApiOperation({ summary: 'List submitted payment transactions and the approved, pending and outstanding order balances.' })
  async payments(@Param('orderCode') orderCode: string, @Req() request: PanelRequest) {
    await this.assertOrderScope(orderCode, request.user);
    return this.service.listPaymentTransactions(orderCode);
  }

  @Post(':orderCode/payments')
  @RequireAccess('order.payment.submit')
  @ApiOperation({ summary: 'Register a manual payment transaction for finance review.' })
  async createPayment(
    @Param('orderCode') orderCode: string,
    @Body() body: CreateOrderPaymentTransactionDto,
    @Req() request: PanelRequest,
  ) {
    await this.assertOrderScope(orderCode, request.user);
    return this.service.createPaymentTransaction(orderCode, body, { actorType: 'user', actorId: request.user.userId });
  }

  @Post(':orderCode/payments/:paymentId/review')
  @RequireAccess('order.payment.review')
  @ApiOperation({ summary: 'Approve or reject a submitted payment transaction with an audit note.' })
  async reviewPayment(
    @Param('orderCode') orderCode: string,
    @Param('paymentId') paymentId: string,
    @Body() body: ReviewOrderPaymentTransactionDto,
    @Req() request: PanelRequest,
  ) {
    await this.assertOrderScope(orderCode, request.user);
    return this.service.reviewPaymentTransaction(orderCode, paymentId, body, { actorType: 'user', actorId: request.user.userId });
  }

  @Post(':orderCode/assign-branch')
  @RequireAccess('order.assign')
  @ApiOperation({ summary: 'Assign an order to a branch in its province zone. Platform or zone managers only.' })
  async assignBranch(@Param('orderCode') orderCode: string, @Body() body: AssignOrderBranchDto, @Req() request: PanelRequest) {
    if (!request.user.roles.includes(PlatformRole.PLATFORM_ADMIN) && !request.user.assignments.some(item => item.roleCode === 'zone_manager')) {
      throw new ForbiddenException('Only a zone manager can assign orders to branches.');
    }
    await this.assertOrderScope(orderCode, request.user);
    return this.service.assignOrderBranch(orderCode, body.branchId, request.user.userId, body.note);
  }

  @Post(':orderCode/meta/events')
  @RequireAccess('order.manage')
  @ApiOperation({ summary: 'Append an audited status event from the Core panel.' })
  async applyPanelEvent(
    @Param('orderCode') orderCode: string,
    @Body() body: CreateOrderMetaEventDto,
    @Req() request: PanelRequest,
  ) {
    await this.assertOrderScope(orderCode, request.user);
    if (body.scope !== OrderMetaScope.ORDER || body.toStatus !== OrderStatus.CANCELLED) {
      throw new ForbiddenException('The panel may only cancel an order before transport assignment. Other lifecycle stages are confirmed by the seller or assigned logistics actor.');
    }
    return this.service.cancelOrderFromPanel(orderCode, body, {
      actorType: 'user',
      actorId: request.user.userId,
    });
  }
}
