import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { PurchaseReturnService } from './purchase-return.service';

@Controller('procurement/returns')
@UseGuards(TenantAccessGuard,BusinessPermissionsGuard)
export class PurchaseReturnController {
  constructor(private readonly returns:PurchaseReturnService){}
  @Get() @RequirePermissions('procurement.manage','accounting.read')
  list(@Req() r:TenantRequest){return this.returns.list(r);}
  @Get('eligible') @RequirePermissions('procurement.manage','accounting.read')
  eligible(@Req() r:TenantRequest){return this.returns.eligible(r);}
  @Post() @RequirePermissions('procurement.manage','inventory.write','accounting.write')
  create(@Req() r:TenantRequest,@Body() b:any){return this.returns.create(r,b);}
  @Post(':id/resume') @RequirePermissions('procurement.manage','inventory.write','accounting.write')
  resume(@Req() r:TenantRequest,@Param('id') id:string){return this.returns.resume(r,id);}
}
