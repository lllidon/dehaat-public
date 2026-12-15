import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantRequest } from '../../common/tenant-request';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { RequirePermissions } from '../auth/access';
import { AcceptBusinessServiceQuoteDto, CreateBusinessServiceRequestDto } from './service-request.dto';
import { ServiceIntegrationService } from './service-integration.service';

@ApiTags('Business / Service Requests')
@ApiBearerAuth()
@Controller('service-requests')
@UseGuards(TenantAccessGuard, BusinessPermissionsGuard)
export class BusinessServiceRequestsController {
  constructor(private readonly integration: ServiceIntegrationService) {}

  @Post()
  @RequirePermissions('service.requests.create')
  create(@Req() request: TenantRequest, @Body() input: CreateBusinessServiceRequestDto) {
    return this.integration.createRequest(request.tenant, input);
  }

  @Post(':id/accept-quote')
  @RequirePermissions('service.requests.create')
  acceptQuote(@Req() request: TenantRequest, @Param('id') id: string, @Body() input: AcceptBusinessServiceQuoteDto) {
    return this.integration.acceptQuote(request.tenant, id, input.assignmentId);
  }

  @Get(':id')
  @RequirePermissions('service.requests.read')
  get(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.integration.getRequest(request.tenant, id);
  }
}
