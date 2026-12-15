import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { MemberAuthGuard, ServiceMemberRequest } from '../../core-identity/member-auth.guard';
import { JobsService } from '../application/jobs.service';
import { SubmitServiceQuoteDto, UpdateServiceJobDto } from './service-request.dto';

@ApiTags('Provider Assignments')
@ApiBearerAuth('bearer')
@Controller('assignments')
@UseGuards(MemberAuthGuard)
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get()
  @ApiOperation({ summary: 'List assignments for the current provider', description: 'Returns assignments associated with any provider profile owned by the authenticated Core member.' })
  @ApiOkResponse({ description: 'Provider assignments returned.' })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or expired Core access token.' })
  @ApiForbiddenResponse({ description: 'The member does not have service.workspace.access.' })
  list(@Req() request: ServiceMemberRequest) {
    return this.jobs.listMine(request.member);
  }

  @Post(':id/accept')
  @ApiOperation({ summary: 'Accept an offered assignment', description: 'Accepts an assignment currently offered to one of the member provider profiles. Requires service.assignment.accept.' })
  @ApiParam({ name: 'id', description: 'MongoDB ObjectId of the assignment.', example: '665f1a2b3c4d5e6f708192a3' })
  @ApiOkResponse({ description: 'Assignment accepted.' })
  @ApiBadRequestResponse({ description: 'Invalid assignment identifier.' })
  @ApiConflictResponse({ description: 'The assignment is no longer offered or does not belong to this provider.' })
  @ApiForbiddenResponse({ description: 'The member lacks service.assignment.accept.' })
  accept(@Req() request: ServiceMemberRequest, @Param('id') id: string) {
    return this.jobs.respond(request.member, id, 'accepted');
  }

  @Post(':id/decline')
  @ApiOperation({ summary: 'Decline an offered assignment' })
  @ApiParam({ name: 'id', description: 'MongoDB ObjectId of the assignment.', example: '665f1a2b3c4d5e6f708192a3' })
  @ApiOkResponse({ description: 'Assignment declined.' })
  @ApiBadRequestResponse({ description: 'Invalid assignment identifier.' })
  @ApiConflictResponse({ description: 'The assignment is no longer offered or does not belong to this provider.' })
  decline(@Req() request: ServiceMemberRequest, @Param('id') id: string) {
    return this.jobs.respond(request.member, id, 'declined');
  }

  @Post(':id/quote')
  @ApiOperation({ summary: 'Submit or revise a price quote for an accepted service request' })
  @ApiParam({ name: 'id', description: 'MongoDB ObjectId of the provider assignment.' })
  @ApiOkResponse({ description: 'Provider quote saved.' })
  @ApiConflictResponse({ description: 'Assignment is not in an eligible state.' })
  submitQuote(@Req() request: ServiceMemberRequest, @Param('id') id: string, @Body() input: SubmitServiceQuoteDto) {
    return this.jobs.submitQuote(request.member, id, input);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update assignment execution status', description: 'Moves an accepted assignment to in_progress or an in_progress assignment to completed. Completion requires at least one proof.' })
  @ApiParam({ name: 'id', description: 'MongoDB ObjectId of the assignment.', example: '665f1a2b3c4d5e6f708192a3' })
  @ApiOkResponse({ description: 'Assignment status updated.' })
  @ApiBadRequestResponse({ description: 'Invalid status transition or invalid proof storage key.' })
  @ApiConflictResponse({ description: 'The assignment status changed before this update was applied.' })
  @ApiForbiddenResponse({ description: 'The member lacks service.job.update.' })
  @ApiNotFoundResponse({ description: 'Assignment was not found for the current provider.' })
  updateStatus(@Req() request: ServiceMemberRequest, @Param('id') id: string, @Body() input: UpdateServiceJobDto) {
    return this.jobs.updateStatus(request.member, id, input);
  }
}
