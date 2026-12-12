import { BadRequestException, Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { CoreIntegrationGuard } from '../../../../platform/http/guards/core-integration.guard';
import { OrderService } from '../../order.service';
import { AttachBusinessOrderReferenceDto, CreateOrderDto, CreateOrderMetaEventDto } from './dto/order.dto';
import { OrderSourceSystem } from '../../domain/order.enums';

@ApiTags('Integration / Marketplace Orders')
@UseGuards(CoreIntegrationGuard)
@Controller('integration/orders')
export class OrderIntegrationController {
  constructor(private readonly service: OrderService) {}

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
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
@Controller('panel/orders')
export class PanelOrderController {
  constructor(private readonly service: OrderService) {}

  @Get()
  @RequireAccess('order.read')
  @ApiOperation({ summary: 'Search canonical marketplace orders and current status projections.' })
  list(@Query() query: Record<string, any>) {
    return this.service.listOrders(query);
  }

  @Get(':orderCode')
  @RequireAccess('order.read')
  @ApiOperation({ summary: 'Get an order with all immutable line items and current metadata status.' })
  detail(@Param('orderCode') orderCode: string) {
    return this.service.getOrderDetail(orderCode);
  }

  @Get(':orderCode/items')
  @RequireAccess('order.read')
  @ApiOperation({ summary: 'List the separately stored order line items.' })
  items(@Param('orderCode') orderCode: string) {
    return this.service.listOrderItems(orderCode);
  }

  @Get(':orderCode/meta')
  @RequireAccess('order.read')
  @ApiOperation({ summary: 'Get current order, payment, fulfillment, shipment and refund status.' })
  meta(@Param('orderCode') orderCode: string) {
    return this.service.getOrderMeta(orderCode);
  }

  @Get(':orderCode/meta/events')
  @RequireAccess('order.read')
  @ApiOperation({ summary: 'Get the append-only order lifecycle and audit event history.' })
  events(@Param('orderCode') orderCode: string, @Query('limit') limit = '100') {
    return this.service.listOrderEvents(orderCode, Number(limit));
  }

  @Get(':orderCode/financial')
  @RequireAccess('order.financial.read')
  @ApiOperation({ summary: 'Trace Wallet financial documents linked to this Dehaat order code.' })
  financial(@Param('orderCode') orderCode: string) {
    return this.service.financialDocuments(orderCode);
  }

  @Post(':orderCode/meta/events')
  @RequireAccess('order.manage')
  @ApiOperation({ summary: 'Append an audited status event from the Core panel.' })
  applyPanelEvent(
    @Param('orderCode') orderCode: string,
    @Body() body: CreateOrderMetaEventDto,
    @Req() request: PanelRequest,
  ) {
    return this.service.applyMetaEvent(orderCode, { ...body, sourceSystem: OrderSourceSystem.CORE_PANEL }, {
      actorType: 'user',
      actorId: request.user.userId,
    });
  }
}
