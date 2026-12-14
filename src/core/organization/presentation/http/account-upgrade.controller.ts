import { Body, Controller, Get, Header, Post, Req, UnauthorizedException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { AccountUpgradeService } from '../../application/account-upgrade.service';
import { CreateAccountUpgradeDto } from './dto/account-upgrade.dto';

const CUSTOMER_COOKIE = 'dehaat_customer_session';

function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.cookie;
  if (!raw) return undefined;
  const item = raw.split(';').map(value => value.trim()).find(value => value.startsWith(name + '='));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : undefined;
}

@ApiTags('Customer / Account Upgrade')
@Controller('customer/account-upgrade')
export class CustomerAccountUpgradeController {
  constructor(
    private readonly identity: MemberIdentityService,
    private readonly upgrades: AccountUpgradeService,
  ) {}

  private async customerContext(request: Request) {
    const token = readCookie(request, CUSTOMER_COOKIE);
    if (!token) throw new UnauthorizedException('ابتدا وارد حساب مشتری شوید.');
    const member = await this.identity.getBrowserSession(token);
    if (!member.customerId) throw new UnauthorizedException('پروفایل مشتری به حساب مرکزی متصل نیست.');
    return { member, customerId: member.customerId };
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get account upgrade requests and approved workspace access for the current customer.' })
  async get(@Req() request: Request) {
    const { member, customerId } = await this.customerContext(request);
    return this.upgrades.getForCustomer(member.id, customerId);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Submit a single account upgrade request for the authenticated customer.' })
  async submit(@Req() request: Request, @Body() input: CreateAccountUpgradeDto) {
    const { member, customerId } = await this.customerContext(request);
    return this.upgrades.submit(member, customerId, input);
  }
}
