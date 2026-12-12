import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ParseObjectIdPipe } from '../../../../platform/http/pipes/parse-object-id.pipe';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { BranchNetworkService } from '../../application/branch-network.service';
import { CreateBranchDto, CreateStaffDto, CreateZoneDto, UpdateBranchDto, UpdateStaffDto, UpdateZoneDto } from './dto/branch-network.dto';

@ApiTags('Panel / Zones & Branches')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN, PlatformRole.CUSTOMER_MANAGER, PlatformRole.ZONE_MANAGER, PlatformRole.BRANCH_MANAGER, PlatformRole.BRANCH_STAFF)
@Controller('panel/structure')
export class BranchNetworkController {
  constructor(private readonly network: BranchNetworkService) {}

  @Get('context')
  @RequireAccess('structure.zone.read')
  @ApiOperation({ summary: 'Return the authenticated user zone and branch assignments.' })
  context(@Req() request: PanelRequest) { return { assignments: request.user.assignments }; }

  @Get('zones')
  @RequireAccess('structure.zone.read')
  @ApiOperation({ summary: 'List zones visible to the authenticated user.' })
  zones(@Req() request: PanelRequest) { return this.network.listZones(request.user); }

  @Post('zones')
  @RequireAccess('structure.zone.create')
  @ApiOperation({ summary: 'Create a province zone. Platform administrators only.' })
  createZone(@Body() body: CreateZoneDto, @Req() request: PanelRequest) { return this.network.createZone(body, request.user); }

  @Patch('zones/:id')
  @RequireAccess('structure.zone.update')
  @ApiOperation({ summary: 'Update or deactivate a zone.' })
  updateZone(@Param('id', ParseObjectIdPipe) id: string, @Body() body: UpdateZoneDto, @Req() request: PanelRequest) { return this.network.updateZone(id, body, request.user); }

  @Get('zones/:zoneId/branches')
  @RequireAccess('structure.branch.read')
  @ApiOperation({ summary: 'List branches within an accessible zone.' })
  branches(@Param('zoneId', ParseObjectIdPipe) zoneId: string, @Req() request: PanelRequest) { return this.network.listBranches(zoneId, request.user); }

  @Post('zones/:zoneId/branches')
  @RequireAccess('structure.branch.create')
  @ApiOperation({ summary: 'Create a branch inside a zone. Zone manager or platform administrator.' })
  createBranch(@Param('zoneId', ParseObjectIdPipe) zoneId: string, @Body() body: CreateBranchDto, @Req() request: PanelRequest) { return this.network.createBranch(zoneId, body, request.user); }

  @Patch('branches/:branchId')
  @RequireAccess('structure.branch.update')
  @ApiOperation({ summary: 'Update branch contact details or active state.' })
  updateBranch(@Param('branchId', ParseObjectIdPipe) branchId: string, @Body() body: UpdateBranchDto, @Req() request: PanelRequest) { return this.network.updateBranch(branchId, body, request.user); }

  @Get('staff-roles')
  @RequireAccess('structure.staff.read')
  @ApiOperation({ summary: 'List supported staff roles and their assignable permission sets.' })
  staffRoles() { return this.network.listStaffRoles(); }

  @Get('staff')
  @RequireAccess('structure.staff.read')
  @ApiOperation({ summary: 'List staff assignments within the caller organizational scope.' })
  staff(@Query('zoneId') zoneId: string, @Query('branchId') branchId: string, @Req() request: PanelRequest) { return this.network.listStaff(request.user, zoneId, branchId); }

  @Post('staff')
  @RequireAccess('structure.staff.create')
  @ApiOperation({ summary: 'Create a panel staff account and assign it to a zone or branch.' })
  createStaff(@Body() body: CreateStaffDto, @Req() request: PanelRequest) { return this.network.createStaff(body, request.user); }

  @Patch('staff/:assignmentId')
  @RequireAccess('structure.staff.update')
  @ApiOperation({ summary: 'Update staff permissions or deactivate a staff assignment.' })
  updateStaff(@Param('assignmentId', ParseObjectIdPipe) id: string, @Body() body: UpdateStaffDto, @Req() request: PanelRequest) { return this.network.updateStaff(id, body, request.user); }
}
