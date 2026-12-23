import { BadRequestException, Body, Controller, Delete, Get, Headers, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { CartItemDto, CreateCartDto, InvoicePaymentDto, UpdateCartItemDto, UpdateMarketplaceFulfillmentDto } from './sales.dto';
import { SalesService } from './sales.service';

@ApiTags('sales')
@ApiBearerAuth()
@Controller()
@UseGuards(TenantAccessGuard, BusinessPermissionsGuard)
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Post('carts')
  @RequirePermissions('carts.manage')
  createCart(@Req() request: TenantRequest, @Body() input: CreateCartDto) {
    return this.sales.createCart(request, input);
  }

  @Get('carts/:id')
  @RequirePermissions('carts.manage')
  getCart(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.sales.getCart(request, id);
  }

  @Post('carts/:id/items')
  @RequirePermissions('carts.manage')
  addItem(@Req() request: TenantRequest, @Param('id') id: string, @Body() input: CartItemDto) {
    return this.sales.addCartItem(request, id, input);
  }

  @Patch('carts/:id/items/:itemId')
  @RequirePermissions('carts.manage')
  updateItem(@Req() request: TenantRequest, @Param('id') id: string, @Param('itemId') itemId: string, @Body() input: UpdateCartItemDto) {
    return this.sales.updateCartItem(request, id, itemId, input);
  }

  @Delete('carts/:id/items/:itemId')
  @RequirePermissions('carts.manage')
  removeItem(@Req() request: TenantRequest, @Param('id') id: string, @Param('itemId') itemId: string) {
    return this.sales.removeCartItem(request, id, itemId);
  }

  @Post('carts/:id/convert')
  @ApiOperation({ summary: 'تبدیل سبد خرید به پیش‌فاکتور/فاکتور' })
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'کلید یکتای ۸ تا ۱۸۰ کاراکتری برای جلوگیری از تبدیل تکراری سبد خرید' })
  @RequirePermissions('invoices.create')
  convertCart(@Req() request: TenantRequest, @Param('id') id: string, @Headers('idempotency-key') key?: string) {
    return this.sales.convertCart(request, id, key ?? '');
  }

  @Get('notifications')
  @RequirePermissions('invoices.read')
  notifications(@Req() request: TenantRequest) { return this.sales.businessNotifications(request); }

  @Post('notifications/read-all')
  @RequirePermissions('invoices.read')
  readAllNotifications(@Req() request: TenantRequest) { return this.sales.readBusinessNotifications(request); }

  @Post('notifications/:id/read')
  @RequirePermissions('invoices.read')
  readNotification(@Req() request: TenantRequest, @Param('id') id: string) { return this.sales.readBusinessNotifications(request, id); }

  @Get('marketplace-orders/diagnostics')
  @RequirePermissions('invoices.read')
  marketplaceOrderDiagnostics(@Req() request: TenantRequest, @Query('orderNumber') orderNumber?: string) {
    const value = orderNumber?.trim();
    if (value && !/^[a-zA-Z0-9-]{1,80}$/.test(value)) {
      throw new BadRequestException('شماره سفارش برای ردیابی معتبر نیست.');
    }
    return this.sales.marketplaceOrderDiagnostics(request, value);
  }

  @Post('marketplace-orders/core/finance-sync')
  @RequirePermissions('accounting.write')
  syncCoreFinance(@Req() request: TenantRequest) { return this.sales.syncCoreFinancialOrders(request); }

  @Get('marketplace-orders/core')
  @RequirePermissions('invoices.read')
  coreMarketplaceOrders(@Req() request: TenantRequest) {
    return this.sales.listCoreMarketplaceOrders(request);
  }

  @Get('marketplace-orders/core/:orderCode')
  @RequirePermissions('invoices.read')
  coreMarketplaceOrder(@Req() request: TenantRequest, @Param('orderCode') orderCode: string) {
    return this.sales.getCoreMarketplaceOrder(request, orderCode);
  }

  @Patch('marketplace-orders/core/:orderCode/status')
  @RequirePermissions('invoices.issue')
  updateCoreMarketplaceOrder(@Req() request: TenantRequest, @Param('orderCode') orderCode: string, @Body('toStatus') toStatus: string) {
    return this.sales.updateCoreMarketplaceOrder(request, orderCode, toStatus);
  }

  @Post('marketplace-orders/core/:orderCode/pickup/confirm')
  @RequirePermissions('invoices.issue')
  confirmCoreMarketplacePickup(@Req() request: TenantRequest, @Param('orderCode') orderCode: string, @Body('code') code: string) {
    return this.sales.confirmCoreMarketplacePickup(request, orderCode, code);
  }

  @Patch('marketplace-orders/:orderId/fulfillment')
  @ApiOperation({ summary: 'به‌روزرسانی مرحله آماده‌سازی سفارش بازارگاه' })
  @RequirePermissions('invoices.issue')
  updateMarketplaceFulfillment(
    @Req() request: TenantRequest,
    @Param('orderId') orderId: string,
    @Body() input: UpdateMarketplaceFulfillmentDto,
  ) {
    return this.sales.updateMarketplaceFulfillment(
      request,
      orderId,
      input.status,
      input.status === 'accepted'
        ? { loadingDate: input.loadingDate!, loadingSlot: input.loadingSlot! }
        : undefined,
    );
  }

  @Get('invoices')
  @RequirePermissions('invoices.read')
  invoices(@Req() request: TenantRequest, @Query('page') page?: string, @Query('limit') limit?: string, @Query('status') status?: string, @Query('search') search?: string) {
    return this.sales.listInvoices(request, Number(page) || 1, Number(limit) || 25, status, search);
  }

  @Get('invoices/:id')
  @RequirePermissions('invoices.read')
  invoice(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.sales.getInvoice(request, id);
  }

  @Post('invoices/:id/issue')
  @RequirePermissions('invoices.issue')
  issue(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.sales.issueInvoice(request, id);
  }

  @Post('invoices/:id/payments')
  @RequirePermissions('payments.create')
  addPayment(@Req() request: TenantRequest, @Param('id') id: string, @Body() input: InvoicePaymentDto) {
    return this.sales.addPayment(request, id, input);
  }

  @Post('invoices/:id/void')
  @RequirePermissions('invoices.issue')
  void(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.sales.voidInvoice(request, id);
  }
}
