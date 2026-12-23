import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { InventoryControlService } from './inventory-control.service';

@Controller('inventory/control')
@UseGuards(TenantAccessGuard, BusinessPermissionsGuard)
export class InventoryControlController {
  constructor(private readonly service: InventoryControlService) {}
  @Get('alerts') @RequirePermissions('inventory.read')
  alerts(@Req() r: TenantRequest) { return this.service.alerts(r); }
  @Post('alerts') @RequirePermissions('inventory.write')
  setAlert(@Req() r: TenantRequest, @Body() input: any) { return this.service.setAlert(r, input); }
  @Get('counts') @RequirePermissions('inventory.read')
  counts(@Req() r: TenantRequest, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.service.listCounts(r, Number(page), Number(limit));
  }
  @Post('counts') @RequirePermissions('inventory.write')
  create(@Req() r: TenantRequest, @Body() input: any) { return this.service.createCount(r, input); }
  @Get('counts/:id') @RequirePermissions('inventory.read')
  get(@Req() r: TenantRequest, @Param('id') id: string) { return this.service.getCount(r, id); }
  @Patch('counts/:id/lines/:productId') @RequirePermissions('inventory.write')
  edit(@Req() r: TenantRequest, @Param('id') id: string, @Param('productId') productId: string, @Body() input: any) {
    return this.service.editLine(r, id, productId, input);
  }
  @Post('counts/:id/lines') @RequirePermissions('inventory.write')
  add(@Req() r: TenantRequest, @Param('id') id: string, @Body('productId') productId: string) {
    return this.service.addLine(r, id, productId);
  }
  @Post('counts/:id/finalize') @RequirePermissions('inventory.write')
  finalize(@Req() r: TenantRequest, @Param('id') id: string) { return this.service.finalize(r, id); }
}
