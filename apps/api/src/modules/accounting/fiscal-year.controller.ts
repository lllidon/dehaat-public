import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { YearCloseService } from './year-close.service';
import { FiscalYearService } from './fiscal-year.service';

@Controller('accounting/fiscal-years')
@UseGuards(TenantAccessGuard,BusinessPermissionsGuard)
export class FiscalYearController {
  constructor(private readonly service:FiscalYearService,private readonly years:YearCloseService){}
  @Get() @RequirePermissions('accounting.read')
  list(@Req() r:TenantRequest){return this.service.list(r);}
  @Post() @RequirePermissions('accounting.write')
  create(@Req() r:TenantRequest,@Body() input:any){return this.service.create(r,input);}
  @Post(':id/current') @RequirePermissions('accounting.write')
  current(@Req() r:TenantRequest,@Param('id') id:string){return this.service.change(r,id,'current');}
  @Post(':id/close') @RequirePermissions('accounting.write')
  close(@Req() r:TenantRequest,@Param('id') id:string){return this.years.close(r,id);}
  @Post(':id/reopen') @RequirePermissions('accounting.write')
  reopen(@Req() r:TenantRequest,@Param('id') id:string){return this.years.reopen(r,id);}
}
