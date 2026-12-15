import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ServiceIntegrationGuard } from '../../integrations/service-integration.guard';
import { JobsService } from '../application/jobs.service';
import { AcceptServiceQuoteDto, CreateServiceRequestIntegrationDto } from './service-request.dto';

@ApiTags('Integration / Service Requests')
@ApiSecurity('service-integration')
@Controller('integration/requests')
@UseGuards(ServiceIntegrationGuard)
export class ServiceRequestIntegrationController {
  constructor(private readonly jobs: JobsService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a service request from a trusted platform',
    description: 'Creates a service request and generates assignments for eligible approved providers. The idempotencyKey must be unique for the originating request; duplicate submissions return the existing request.',
  })
  @ApiCreatedResponse({ description: 'Service request created or an existing idempotent request returned.' })
  @ApiBadRequestResponse({ description: 'Invalid request data or invalid scheduled time range.' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid x-service-integration-key.' })
  create(@Body() input: CreateServiceRequestIntegrationDto) {
    return this.jobs.createRequest(input);
  }

  @Post(':id/accept-quote')
  @ApiOperation({ summary: 'Select one provider quote for the owning requester organization' })
  @ApiParam({ name: 'id', description: 'MongoDB ObjectId of the service request.' })
  @ApiCreatedResponse({ description: 'Quote selected and the request atomically assigned to one provider.' })
  acceptQuote(@Param('id') id: string, @Body() input: AcceptServiceQuoteDto) {
    return this.jobs.acceptQuote(id, input);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a service request by ID for its owning organization' })
  @ApiParam({ name: 'id', description: 'MongoDB ObjectId of the service request.', example: '665f1a2b3c4d5e6f708192a3' })
  @ApiQuery({ name: 'requesterOrganizationId', required: true, description: 'MongoDB ObjectId of the organization that created the request.', example: '665f1a2b3c4d5e6f708192a4' })
  @ApiOkResponse({ description: 'Service request returned.' })
  @ApiBadRequestResponse({ description: 'Invalid request or organization identifier.' })
  @ApiNotFoundResponse({ description: 'Request not found for the supplied organization.' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid x-service-integration-key.' })
  get(@Param('id') id: string, @Query('requesterOrganizationId') organizationId: string) {
    return this.jobs.getRequest(id, organizationId);
  }
}
