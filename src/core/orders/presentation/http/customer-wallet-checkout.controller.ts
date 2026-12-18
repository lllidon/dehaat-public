import { ShippingService } from '../../shipping';
import { Body, Controller, Header, Param, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import type { Request } from 'express';
import { Model } from 'mongoose';
import { CoreIntegrationGuard } from '../../../../platform/http/guards/core-integration.guard';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { CustomerRecord } from '../../../customer/infrastructure/persistence/customer.schema';
import { OrderService } from '../../order.service';
import { WalletTopUpService } from '../../../wallet/wallet-topup.service';
import { CompleteGatewayCheckoutDto, CreateWalletCheckoutDto } from './dto/order.dto';

const CUSTOMER_COOKIE = 'dehaat_customer_session';

function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.cookie;
  if (!raw) return undefined;
  const item = raw.split(';').map(value => value.trim()).find(value => value.startsWith(name + '='));
  if (!item) return undefined;
  try { return decodeURIComponent(item.slice(name.length + 1)); } catch { return undefined; }
}

async function resolveCustomer(request: Request, identity: MemberIdentityService, customers: Model<CustomerRecord>) {
  const token = readCookie(request, CUSTOMER_COOKIE);
  if (!token) throw new UnauthorizedException('برای پرداخت سفارش ابتدا وارد حساب مشتری شوید.');
  const member = await identity.getBrowserSession(token);
  let customer = member.customerId ? await customers.findById(member.customerId).exec() : null;
  if (!customer && member.phone) {
    customer = await customers.findOne({ mobile: member.phone }).exec();
    if (customer) await identity.linkCustomerProfile(member.id, String(customer._id));
  }
  if (!customer || customer.status === 'archived') throw new UnauthorizedException('پروفایل مشتری فعال نیست.');
  return { member, customer };
}

@ApiTags('Integration / Customer Wallet Checkout')
@UseGuards(CoreIntegrationGuard)
@Controller('integration/customer-wallet-checkouts')
export class CustomerWalletCheckoutController {
  constructor(
    private readonly identity: MemberIdentityService,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
    private readonly orders: OrderService,
    private readonly shipping: ShippingService,
  ) {}

  @Post('quote')
  @Header('Cache-Control', 'no-store')
  async quote(@Req() request: Request, @Body() input: CreateWalletCheckoutDto) {
    const { customer } = await resolveCustomer(request, this.identity, this.customers);
    return this.shipping.quote(String(customer._id), input);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Create seller-specific B2C orders and charge them through the authenticated customer IRR wallet.' })
  async create(@Req() request: Request, @Body() input: CreateWalletCheckoutDto) {
    const { customer } = await resolveCustomer(request, this.identity, this.customers);
    await this.shipping.quote(String(customer._id), input, true);
    return this.orders.createAndPayWalletCheckout(String(customer._id), input.checkoutGroupId, input.orders);
  }

  @Post('pending')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Create seller-specific B2C wallet-payable orders without charging the wallet before an online gateway top-up.' })
  async createPending(@Req() request: Request, @Body() input: CreateWalletCheckoutDto) {
    const { customer } = await resolveCustomer(request, this.identity, this.customers);
    await this.shipping.quote(String(customer._id), input, true);
    return this.orders.createPendingWalletCheckout(String(customer._id), input.checkoutGroupId, input.orders);
  }
}

@ApiTags('Customer Wallet Order Payment')
@Controller('customer/orders')
export class CustomerOrderWalletPaymentController {
  constructor(
    private readonly identity: MemberIdentityService,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
    private readonly orders: OrderService,
    private readonly topUps: WalletTopUpService,
  ) {}

  @Post(':orderCode/pay-wallet')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Retry wallet payment for an unpaid order owned by the authenticated customer.' })
  async pay(@Req() request: Request, @Param('orderCode') orderCode: string) {
    const { member, customer } = await resolveCustomer(request, this.identity, this.customers);
    return this.orders.payOrderFromWallet(orderCode, String(customer._id), { actorType: 'user', actorId: member.id });
  }

  @Post('checkout-groups/:checkoutGroupId/pay-gateway')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Verify a paid cart-checkout gateway top-up and settle its pending seller orders from the credited wallet.' })
  async payGatewayCheckout(
    @Req() request: Request,
    @Param('checkoutGroupId') checkoutGroupId: string,
    @Body() input: CompleteGatewayCheckoutDto,
  ) {
    const { member, customer } = await resolveCustomer(request, this.identity, this.customers);
    const payment = await this.topUps.getConfirmedCheckoutPayment(
      input.paymentId,
      String(customer._id),
      checkoutGroupId,
    );
    return this.orders.payWalletCheckoutGroup(
      String(customer._id),
      checkoutGroupId,
      payment.amountMinor,
      { actorType: 'user', actorId: member.id },
    );
  }
}
