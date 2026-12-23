import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { ControlReportsService } from './control-reports.service';

@Controller('accounting/control-reports')
@UseGuards(TenantAccessGuard,BusinessPermissionsGuard)
export class ControlReportsController {
  constructor(private readonly reports:ControlReportsService){}
  @Get('balance') @RequirePermissions('accounting.read')
  balance(@Req() r:TenantRequest,@Query('asOf') asOf?:string){return this.reports.balance(r,asOf);}
  @Get('aging') @RequirePermissions('accounting.read')
  aging(@Req() r:TenantRequest){return this.reports.aging(r);}
  @Get('inventory') @RequirePermissions('accounting.read','inventory.read')
  inventory(@Req() r:TenantRequest){return this.reports.inventory(r);}
}
