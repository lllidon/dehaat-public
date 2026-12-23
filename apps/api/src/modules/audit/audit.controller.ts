import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit')
@UseGuards(TenantAccessGuard,BusinessPermissionsGuard)
export class AuditController {
  @Get()
  @RequirePermissions('settings.manage')
  async list(@Req() r:TenantRequest,@Query('page') page?:string,@Query('status') status?:string){
    const db=r.tenantConnection.db;
    if(!db)throw Error('Tenant database unavailable');
    const p=Math.max(1,Math.min(100000,Math.floor(Number(page))||1));
    const filter=status&&['pending','succeeded','failed'].includes(status)?{status}:{};
    const c=db.collection('audit_events');
    const [items,total]=await Promise.all([c.find(filter).sort({_id:-1}).skip((p-1)*50).limit(50).toArray(),c.countDocuments(filter)]);
    return {items,total,page:p,limit:50};
  }
}
