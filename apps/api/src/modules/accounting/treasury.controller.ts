import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { TreasuryService } from './treasury.service';

@Controller('accounting/finance')
@UseGuards(TenantAccessGuard,BusinessPermissionsGuard)
export class TreasuryController {
  constructor(private readonly treasury:TreasuryService) {}
  @Get('categories') @RequirePermissions('accounting.read')
  categories(@Req() r:TenantRequest){return this.treasury.categories(r);}
  @Post('categories') @RequirePermissions('accounting.write')
  category(@Req() r:TenantRequest,@Body() b:any){return this.treasury.createCategory(r,b);}
  @Get('accounts') @RequirePermissions('accounting.read')
  accounts(@Req() r:TenantRequest){return this.treasury.accounts(r);}
  @Post('accounts') @RequirePermissions('accounting.write')
  createAccount(@Req() r:TenantRequest,@Body() b:any){return this.treasury.createAccount(r,b);}
  @Get('operations') @RequirePermissions('accounting.read')
  operations(@Req() r:TenantRequest,@Query('page') p?:string,@Query('limit') n?:string){return this.treasury.operations(r,Number(p),Number(n));}
  @Post('operations') @RequirePermissions('accounting.write')
  operation(@Req() r:TenantRequest,@Body() b:any){return this.treasury.operation(r,b);}
  @Post('operations/:id/reverse') @RequirePermissions('accounting.write')
  reverse(@Req() r:TenantRequest,@Param('id') id:string){return this.treasury.reverse(r,id);}
  @Get('suppliers') @RequirePermissions('accounting.read')
  suppliers(@Req() r:TenantRequest){return this.treasury.suppliers(r);}
  @Post('suppliers') @RequirePermissions('accounting.write')
  createSupplier(@Req() r:TenantRequest,@Body() b:any){return this.treasury.createSupplier(r,b);}
  @Get('payables') @RequirePermissions('accounting.read')
  payables(@Req() r:TenantRequest){return this.treasury.payables(r);}
  @Get('pending-purchases') @RequirePermissions('accounting.read')
  pending(@Req() r:TenantRequest){return this.treasury.pendingPurchases(r);}
  @Post('purchases/:id/reconcile') @RequirePermissions('accounting.write')
  reconcile(@Req() r:TenantRequest,@Param('id') id:string){return this.treasury.reconcilePurchase(r,id);}
  @Get('profit-loss') @RequirePermissions('accounting.read')
  profitLoss(@Req() r:TenantRequest,@Query('from') from?:string,@Query('to') to?:string){return this.treasury.profitLoss(r,from,to);}
}
