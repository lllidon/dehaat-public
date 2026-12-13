import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ServiceIntegrationGuard } from '../../integrations/service-integration.guard';
import { JobsService } from '../application/jobs.service';
import { CreateServiceRequestIntegrationDto } from './service-request.dto';

@ApiTags('Integration / Service Requests')
@Controller('integration/requests')
@UseGuards(ServiceIntegrationGuard)
export class ServiceRequestIntegrationController {
  constructor(private readonly jobs: JobsService) {}
  @Post()
  create(@Body() input: CreateServiceRequestIntegrationDto) { return this.jobs.createRequest(input); }
  @Get(':id')
  get(@Param('id') id: string, @Query('requesterOrganizationId') organizationId: string) { return this.jobs.getRequest(id, organizationId); }
}
