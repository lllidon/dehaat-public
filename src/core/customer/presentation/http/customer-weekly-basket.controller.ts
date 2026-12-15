import { Body, Controller, Delete, Get, Header, Headers, Param, Patch, Post, Req, UnauthorizedException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import type { Request } from 'express';
import { Model } from 'mongoose';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { CustomerRecord } from '../../infrastructure/persistence/customer.schema';
import { CustomerWeeklyBasketService } from '../../application/customer-weekly-basket.service';
import { CustomerWeeklyBasketMutationDto, CustomerWeeklySubscriptionDto } from './dto/customer-weekly-basket.dto';

const CUSTOMER_COOKIE = 'dehaat_customer_session';
function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.cookie;
  if (!raw) return undefined;
  const item = raw.split(';').map(value => value.trim()).find(value => value.startsWith(name + '='));
  if (!item) return undefined;
  try { return decodeURIComponent(item.slice(name.length + 1)); } catch { return undefined; }
}

@ApiTags('Customer Weekly Basket')
@Controller('customer/weekly-basket')
export class CustomerWeeklyBasketController {
  constructor(
    private readonly identity: MemberIdentityService,
    private readonly weeklyBasket: CustomerWeeklyBasketService,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
  ) {}

  private async customerId(request: Request): Promise<string> {
    const token = readCookie(request, CUSTOMER_COOKIE);
    if (!token) throw new UnauthorizedException('برای استفاده از سبد هفتگی ابتدا وارد حساب مشتری شوید.');
    const member = await this.identity.getBrowserSession(token);
    let customer = member.customerId ? await this.customers.findById(member.customerId).exec() : null;
    if (!customer && member.phone) {
      customer = await this.customers.findOne({ mobile: member.phone }).exec();
      if (customer) await this.identity.linkCustomerProfile(member.id, String(customer._id));
    }
    if (!customer) throw new UnauthorizedException('پروفایل مشتری به حساب مرکزی متصل نیست.');
    return String(customer._id);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get the authenticated customer weekly basket.' })
  async get(@Req() request: Request) {
    return this.weeklyBasket.getBasket(await this.customerId(request));
  }

  @Post('items')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Add, set or remove a product in the weekly basket.' })
  async mutate(@Req() request: Request, @Body() input: CustomerWeeklyBasketMutationDto) {
    return this.weeklyBasket.mutateBasket(await this.customerId(request), input);
  }

  @Delete()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Clear the authenticated customer weekly basket.' })
  async clear(@Req() request: Request) {
    return this.weeklyBasket.clearBasket(await this.customerId(request));
  }

  @Get('subscription')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get weekly subscription, upcoming delivery occurrences and customer addresses.' })
  async readSubscription(@Req() request: Request) {
    return this.weeklyBasket.readSubscription(await this.customerId(request));
  }

  @Post('subscription')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Create a weekly basket delivery subscription.' })
  async createSubscription(@Req() request: Request, @Body() input: CustomerWeeklySubscriptionDto) {
    return this.weeklyBasket.createSubscription(await this.customerId(request), input);
  }

  @Patch('subscription')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Update the active weekly basket delivery schedule.' })
  async updateSubscription(@Req() request: Request, @Body() input: CustomerWeeklySubscriptionDto) {
    return this.weeklyBasket.updateSubscription(await this.customerId(request), input);
  }

  @Post('subscription/pause')
  @Header('Cache-Control', 'no-store')
  async pause(@Req() request: Request) {
    return this.weeklyBasket.pauseSubscription(await this.customerId(request));
  }

  @Post('subscription/resume')
  @Header('Cache-Control', 'no-store')
  async resume(@Req() request: Request) {
    return this.weeklyBasket.resumeSubscription(await this.customerId(request));
  }

  @Post('subscription/cancel')
  @Header('Cache-Control', 'no-store')
  async cancel(@Req() request: Request) {
    return this.weeklyBasket.cancelSubscription(await this.customerId(request));
  }

  @Post('subscription/occurrences/:id/cancel')
  @Header('Cache-Control', 'no-store')
  async cancelOccurrence(@Req() request: Request, @Param('id') id: string) {
    return this.weeklyBasket.cancelOccurrence(await this.customerId(request), id);
  }
}
