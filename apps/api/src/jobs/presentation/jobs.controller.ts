import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { MemberAuthGuard, ServiceMemberRequest } from '../../core-identity/member-auth.guard';
import { JobsService } from '../application/jobs.service';
import { UpdateServiceJobDto } from './service-request.dto';

@ApiTags('Provider Assignments')
@ApiBearerAuth()
@Controller('assignments')
@UseGuards(MemberAuthGuard)
export class JobsController {
  constructor(private readonly jobs: JobsService) {}
  @Get()
  list(@Req() request: ServiceMemberRequest) { return this.jobs.listMine(request.member); }
  @Post(':id/accept')
  accept(@Req() request: ServiceMemberRequest, @Param('id') id: string) { return this.jobs.respond(request.member, id, 'accepted'); }
  @Post(':id/decline')
  decline(@Req() request: ServiceMemberRequest, @Param('id') id: string) { return this.jobs.respond(request.member, id, 'declined'); }
  @Patch(':id/status')
  updateStatus(@Req() request: ServiceMemberRequest, @Param('id') id: string, @Body() input: UpdateServiceJobDto) { return this.jobs.updateStatus(request.member, id, input); }
}
