import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { LedgerService } from './ledger.service';

@ApiTags('ledger')
@ApiBearerAuth()
@Controller('accounting/ledger')
@UseGuards(TenantAccessGuard,BusinessPermissionsGuard)
export class LedgerController {
  constructor(private readonly ledger:LedgerService) {}
  @Post('accounts') @RequirePermissions('accounting.write')
  account(@Req() r:TenantRequest,@Body() b:any) { return this.ledger.createAccount(r,b); }
  @Post('journals') @RequirePermissions('accounting.write')
  journal(@Req() r:TenantRequest,@Body() b:any) { return this.ledger.manual(r,b); }
  @Post('journals/:id/reverse') @RequirePermissions('accounting.write')
  reverse(@Req() r:TenantRequest,@Param('id') id:string,@Body() b:any) { return this.ledger.reverse(r,id,b); }
  @Get('report') @RequirePermissions('accounting.read')
  report(@Req() r:TenantRequest) { return this.ledger.report(r); }
  @Get('accounts/:code/movements') @RequirePermissions('accounting.read')
  movements(@Req() r:TenantRequest,@Param('code') code:string,@Query('page') page?:string) { return this.ledger.movements(r,code,Number(page)||1); }
}
