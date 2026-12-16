import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
@UseGuards(TenantAccessGuard, BusinessPermissionsGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('sales-by-quality')
  @RequirePermissions('invoices.read')
  @ApiQuery({ name: 'from', required: false, description: 'ISO date/time' })
  @ApiQuery({ name: 'to', required: false, description: 'ISO date/time' })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'qualityCode', required: false })
  salesByQuality(
    @Req() request: TenantRequest,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('productId') productId?: string,
    @Query('qualityCode') qualityCode?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.reports.salesByQuality(request, { from, to, productId, qualityCode, page: Number(page) || 1, limit: Number(limit) || 50 });
  }

  @Get('inventory-by-quality')
  @RequirePermissions('inventory.read')
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'warehouseId', required: false })
  @ApiQuery({ name: 'qualityCode', required: false })
  inventoryByQuality(
    @Req() request: TenantRequest,
    @Query('productId') productId?: string,
    @Query('warehouseId') warehouseId?: string,
    @Query('qualityCode') qualityCode?: string,
  ) {
    return this.reports.inventoryByQuality(request, { productId, warehouseId, qualityCode });
  }
}
