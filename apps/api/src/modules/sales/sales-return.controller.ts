import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { SalesReturnService } from './sales-return.service';

@Controller('sales-returns')
@UseGuards(TenantAccessGuard,BusinessPermissionsGuard)
export class SalesReturnController {
  constructor(private readonly returns:SalesReturnService){}
  @Get('eligible') @RequirePermissions('invoices.read')
  eligible(@Req() r:TenantRequest,@Query('page') p?:string,@Query('search') q?:string){
    return this.returns.eligible(r,Number(p)||1,q||'');
  }
  @Get('refund-accounts') @RequirePermissions('invoices.issue')
  accounts(@Req() r:TenantRequest){return this.returns.refundAccounts(r);}
  @Get('invoices/:id') @RequirePermissions('invoices.read')
  invoice(@Req() r:TenantRequest,@Param('id') id:string){return this.returns.invoiceInfo(r,id);}
  @Get() @RequirePermissions('invoices.read')
  list(@Req() r:TenantRequest,@Query('page') p?:string,@Query('limit') limit?:string,
    @Query('search') search?:string,@Query('status') status?:string,@Query('from') from?:string,@Query('to') to?:string){
    return this.returns.list(r,Number(p)||1,{limit:Number(limit)||undefined,search,status,from,to});
  }
  @Post() @RequirePermissions('invoices.issue')
  create(@Req() r:TenantRequest,@Body() b:any){return this.returns.create(r,b);}
  @Post(':id/retry') @RequirePermissions('invoices.issue')
  retry(@Req() r:TenantRequest,@Param('id') id:string){return this.returns.resume(r,id);}
}
