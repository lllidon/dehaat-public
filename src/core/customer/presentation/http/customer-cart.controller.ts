import { Body, Controller, Delete, Get, Header, Post, Put, Req, UnauthorizedException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { CustomerRecord } from '../../infrastructure/persistence/customer.schema';
import { CustomerCartService } from '../../application/customer-cart.service';
import { CustomerCartDto, MergeCustomerCartDto } from './dto/customer-cart.dto';

const CUSTOMER_COOKIE = 'dehaat_customer_session';

function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.cookie;
  if (!raw) return undefined;
  const item = raw.split(';').map(value => value.trim()).find(value => value.startsWith(name + '='));
  if (!item) return undefined;
  try { return decodeURIComponent(item.slice(name.length + 1)); } catch { return undefined; }
}

@ApiTags('Customer Cart')
@Controller('customer/cart')
export class CustomerCartController {
  constructor(
    private readonly identity: MemberIdentityService,
    private readonly cart: CustomerCartService,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
  ) {}

  private async customerId(request: Request): Promise<string> {
    const token = readCookie(request, CUSTOMER_COOKIE);
    if (!token) throw new UnauthorizedException('برای ذخیره سبد خرید ابتدا وارد حساب مشتری شوید.');
    const member = await this.identity.getBrowserSession(token);
    let customer = member.customerId
      ? await this.customers.findById(member.customerId).exec()
      : null;
    if (!customer && member.phone) {
      customer = await this.customers.findOne({ mobile: member.phone }).exec();
      if (customer) await this.identity.linkCustomerProfile(member.id, String(customer._id));
    }
    if (!customer) throw new UnauthorizedException('پروفایل مشتری به حساب مرکزی متصل نیست.');
    return String(customer._id);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get the authenticated customer cart stored in Core.' })
  async get(@Req() request: Request) {
    return this.cart.get(await this.customerId(request));
  }

  @Put()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Replace the authenticated customer cart.' })
  async replace(@Req() request: Request, @Body() input: CustomerCartDto) {
    return this.cart.replace(await this.customerId(request), input);
  }

  @Post('merge')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Idempotently merge a guest browser cart into the authenticated customer cart.' })
  async merge(@Req() request: Request, @Body() input: MergeCustomerCartDto) {
    return this.cart.merge(await this.customerId(request), input);
  }

  @Delete()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Clear the authenticated customer cart.' })
  async clear(@Req() request: Request) {
    return this.cart.clear(await this.customerId(request));
  }
}
