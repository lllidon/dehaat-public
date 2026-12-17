import { Body, Controller, Get, Header, Param, Post, Query, Req, Res, UnauthorizedException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import type { Request, Response } from 'express';
import { Model } from 'mongoose';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { CustomerRecord } from '../../../customer/infrastructure/persistence/customer.schema';
import { WalletService } from '../../wallet.service';
import { WalletTopUpService } from '../../wallet-topup.service';
import { CreateWalletCardTransferDto, CreateWalletGatewayPaymentDto } from './dto/wallet.dto';

const CUSTOMER_COOKIE = 'dehaat_customer_session';

function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.cookie;
  if (!raw) return undefined;
  const item = raw.split(';').map(value => value.trim()).find(value => value.startsWith(name + '='));
  if (!item) return undefined;
  try { return decodeURIComponent(item.slice(name.length + 1)); } catch { return undefined; }
}

@ApiTags('Customer Wallet')
@Controller('customer/wallet')
export class CustomerWalletController {
  constructor(
    private readonly identity: MemberIdentityService,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
    private readonly wallets: WalletService,
    private readonly topUps: WalletTopUpService,
  ) {}

  private async resolveCustomer(request: Request) {
    const token = readCookie(request, CUSTOMER_COOKIE);
    if (!token) throw new UnauthorizedException('برای استفاده از کیف پول ابتدا وارد حساب مشتری شوید.');
    const member = await this.identity.getBrowserSession(token);
    let customer = member.customerId ? await this.customers.findById(member.customerId).exec() : null;
    if (!customer && member.phone) {
      customer = await this.customers.findOne({ mobile: member.phone }).exec();
      if (customer) await this.identity.linkCustomerProfile(member.id, String(customer._id));
    }
    if (!customer || customer.status === 'archived') {
      throw new UnauthorizedException('پروفایل مشتری به حساب مرکزی متصل نیست یا فعال نیست.');
    }
    return { member, customer };
  }

  private async walletFor(customerId: string) {
    return this.topUps.getCustomerWallet(customerId);
  }

  @Get('config')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get customer-visible wallet funding methods and destination account details.' })
  async config(@Req() request: Request) {
    const { customer } = await this.resolveCustomer(request);
    await this.walletFor(String(customer._id));
    return this.topUps.getPublicConfig();
  }

  @Get('transactions')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List the authenticated customer wallet ledger transactions.' })
  async transactions(@Req() request: Request, @Query('limit') limit = '100') {
    const { customer } = await this.resolveCustomer(request);
    const wallet: any = await this.walletFor(String(customer._id));
    return this.wallets.transactionsForWallet(String(wallet._id), Number(limit));
  }

  @Get('topups')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List card-transfer evidence and online gateway top-ups for the authenticated customer.' })
  async topups(@Req() request: Request) {
    const { customer } = await this.resolveCustomer(request);
    const wallet: any = await this.walletFor(String(customer._id));
    return this.topUps.listCustomerTopUps(String(wallet._id), String(customer._id));
  }

  @Get('gateway-payments/:paymentId')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get a single gateway payment belonging to the authenticated customer.' })
  async gatewayPayment(@Req() request: Request, @Param('paymentId') paymentId: string) {
    const { customer } = await this.resolveCustomer(request);
    return this.topUps.getCustomerGatewayPayment(paymentId, String(customer._id));
  }

  @Post('gateway-payments/:paymentId/reconcile')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Re-verify a pending Zarinpal callback and safely reconcile its wallet deposit.' })
  async reconcileGatewayPayment(@Req() request: Request, @Param('paymentId') paymentId: string) {
    const { customer } = await this.resolveCustomer(request);
    return this.topUps.reconcileCustomerGatewayPayment(paymentId, String(customer._id));
  }

  @Get('checkout-groups/:checkoutGroupId/paid-gateway')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Check whether an online gateway payment for this customer checkout group has already been verified.' })
  async paidCheckoutGatewayPayment(@Req() request: Request, @Param('checkoutGroupId') checkoutGroupId: string) {
    const { customer } = await this.resolveCustomer(request);
    return {
      payment: await this.topUps.getPaidCheckoutGatewayPayment(String(customer._id), checkoutGroupId),
    };
  }

  @Get('checkout-groups/:checkoutGroupId/pending-gateway')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Reuse an existing pending gateway session for this customer checkout group.' })
  async pendingCheckoutGatewayPayment(@Req() request: Request, @Param('checkoutGroupId') checkoutGroupId: string) {
    const { customer } = await this.resolveCustomer(request);
    return {
      payment: await this.topUps.getReusableCheckoutGatewayPayment(String(customer._id), checkoutGroupId),
    };
  }

  @Post('card-transfers')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Submit a card-to-card wallet top-up for separate finance review.' })
  async submitCardTransfer(@Req() request: Request, @Body() input: CreateWalletCardTransferDto) {
    const { member, customer } = await this.resolveCustomer(request);
    const wallet: any = await this.walletFor(String(customer._id));
    return this.topUps.submitCardTransfer(String(wallet._id), String(customer._id), input, { actorType: 'user', actorId: member.id });
  }

  @Post('gateway')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Create a Zarinpal payment request; wallet credit is posted only after server-side verification.' })
  async createGatewayPayment(@Req() request: Request, @Body() input: CreateWalletGatewayPaymentDto) {
    const { member, customer } = await this.resolveCustomer(request);
    const wallet: any = await this.walletFor(String(customer._id));
    return this.topUps.createGatewayPayment(String(wallet._id), String(customer._id), input.amountMinor, input.requestKey, {
      mobile: customer.mobile,
      email: customer.email,
    }, { actorType: 'user', actorId: member.id }, input.checkoutGroupId);
  }

  @Post('test-gateway')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Create a development-only mock gateway payment for the authenticated customer wallet.' })
  async createTestGatewayPayment(@Req() request: Request, @Body() input: CreateWalletGatewayPaymentDto) {
    const { member, customer } = await this.resolveCustomer(request);
    const wallet: any = await this.walletFor(String(customer._id));
    return this.topUps.createTestGatewayPayment(
      String(wallet._id), String(customer._id), input.amountMinor, input.requestKey,
      { actorType: 'user', actorId: member.id },
      input.checkoutGroupId,
    );
  }

  @Get('test-gateway/:token')
  @Header('Cache-Control', 'private, no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @ApiOperation({ summary: 'Read public payment details for a one-time mock gateway token.' })
  getTestGatewayPayment(@Param('token') token: string) {
    return this.topUps.getTestGatewayPayment(token);
  }

  @Post('test-gateway/:token/confirm')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @ApiOperation({ summary: 'Confirm a development-only mock payment and post an idempotent wallet deposit.' })
  confirmTestGatewayPayment(@Param('token') token: string) {
    return this.topUps.resolveTestGatewayPayment(token, 'confirm');
  }

  @Post('test-gateway/:token/cancel')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @ApiOperation({ summary: 'Cancel a pending development-only mock gateway payment.' })
  cancelTestGatewayPayment(@Param('token') token: string) {
    return this.topUps.resolveTestGatewayPayment(token, 'cancel');
  }

  @Get('gateway/callback')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Verify the payment gateway callback and credit the wallet idempotently.' })
  async gatewayCallback(
    @Query('Authority') authority: string,
    @Query('Status') status: string,
    @Res() response: Response,
  ) {
    try {
      const result = await this.topUps.handleGatewayCallback(authority, status || '');
      const payment: any = result.payment;
      const paymentId = String(payment?._id ?? '');
      const returnUrl = payment?.purpose === 'cart_checkout' && paymentId
        ? this.topUps.checkoutReturnUrl(paymentId)
        : this.topUps.gatewayReturnUrl(result.success ? 'success' : 'failed', paymentId);
      return response.redirect(303, returnUrl);
    } catch {
      const payment = await this.topUps.getGatewayPaymentByAuthority(authority).catch(() => null);
      if (payment?.purpose === 'cart_checkout') {
        return response.redirect(303, this.topUps.checkoutReturnUrl(payment.id));
      }
      return response.redirect(303, this.topUps.gatewayReturnUrl('processing'));
    }
  }
}
