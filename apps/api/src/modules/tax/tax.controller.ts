import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TaxService } from './tax.service';

@Controller('tax')
@UseGuards(TenantAccessGuard,BusinessPermissionsGuard)
@RequirePermissions('settings.manage','accounting.read')
export class TaxController {
  constructor(private readonly tax:TaxService){}
  @Get('configuration') configuration(@Req() r:TenantRequest){return this.tax.configuration(r);}
  @Post('seller') @RequirePermissions('settings.manage','accounting.write')
  seller(@Req() r:TenantRequest,@Body() b:any){return this.tax.seller(r,b);}
  @Post('mappings') @RequirePermissions('settings.manage','accounting.write')
  mapping(@Req() r:TenantRequest,@Body() b:any){return this.tax.mapping(r,b);}
  @Get('invoices') list(@Req() r:TenantRequest,@Query('page') page?:string){return this.tax.list(r,Number(page)||1);}
  @Post('invoices/:id/prepare') @RequirePermissions('settings.manage','accounting.write')
  prepare(@Req() r:TenantRequest,@Param('id') id:string,@Body() b:any){return this.tax.prepare(r,id,b);}
  @Post('reviews/:id/review') @RequirePermissions('settings.manage','accounting.write')
  review(@Req() r:TenantRequest,@Param('id') id:string,@Body() b:any){return this.tax.review(r,id,b);}
  @Post('reviews/:id/export') @RequirePermissions('settings.manage','accounting.read')
  export(@Req() r:TenantRequest,@Param('id') id:string){return this.tax.exportReview(r,id);}
}
