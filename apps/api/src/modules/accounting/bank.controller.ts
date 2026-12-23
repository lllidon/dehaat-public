import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { BankService } from './bank.service';

@Controller('accounting/bank')
@UseGuards(TenantAccessGuard,BusinessPermissionsGuard)
export class BankController {
  constructor(private readonly service:BankService){}
  @Get('checks') @RequirePermissions('accounting.read')
  checks(@Req() r:TenantRequest){return this.service.checks(r);}
  @Get('receivables') @RequirePermissions('accounting.read')
  receivables(@Req() r:TenantRequest){return this.service.receivables(r);}
  @Post('checks') @RequirePermissions('accounting.write')
  create(@Req() r:TenantRequest,@Body() b:any){return this.service.create(r,b);}
  @Post('checks/:id/transition') @RequirePermissions('accounting.write')
  transition(@Req() r:TenantRequest,@Param('id') id:string,@Body() b:any){return this.service.transition(r,id,b);}
  @Get('schedule') @RequirePermissions('accounting.read')
  schedule(@Req() r:TenantRequest){return this.service.schedule(r);}
  @Post('due-dates/:id') @RequirePermissions('accounting.write')
  due(@Req() r:TenantRequest,@Param('id') id:string,@Body() b:any){return this.service.setDue(r,id,b);}
  @Get('accounts/:code/ledger') @RequirePermissions('accounting.read')
  ledger(@Req() r:TenantRequest,@Param('code') code:string){return this.service.bankLedger(r,code);}
  @Post('accounts/:code/reconcile') @RequirePermissions('accounting.write')
  reconcile(@Req() r:TenantRequest,@Param('code') code:string,@Body() b:any){return this.service.reconcile(r,code,b);}
}
