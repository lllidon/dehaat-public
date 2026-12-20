import { Body, ConflictException, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Model } from 'mongoose';
import { PlatformRole } from '../../domain/platform-role';
import { MemberAccountRecord } from '../../infrastructure/persistence/member-identity.schema';
import { PanelAccessGuard } from './guards/panel-access.guard';
import { RequireRoles } from './decorators/require-roles.decorator';
import { RequireAccess } from './guards/require-access.decorator';
import { CreateMemberAccountDto, UpdateMemberAccountDto } from './dto/member-identity.dto';
import { MemberIdentityService } from '../../application/member-identity.service';
import { PanelRequest } from './guards/panel-access.guard';

@ApiTags('Panel / Member Accounts')
@ApiBearerAuth('panel-access-token')
@Controller('panel/members')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
export class MemberAccountsController {
  constructor(@InjectModel(MemberAccountRecord.name) private readonly members: Model<MemberAccountRecord>, private readonly identity: MemberIdentityService) {}

  @Get()
  @RequireAccess('member.account.read')
  list() { return this.members.find().select('-passwordHash').sort({ createdAt: -1 }).limit(500).lean().exec(); }

  @Post()
  @RequireAccess('member.account.create')
  async create(@Body() input: CreateMemberAccountDto, @Req() request: PanelRequest) {
    const alternatives = [input.email?.trim().toLowerCase(), input.phone?.trim(), input.username?.trim().toLowerCase()].filter(Boolean);
    if (!alternatives.length) throw new ConflictException('At least one email, phone or username is required.');
    if (await this.members.exists({ $or: [
      ...(input.email ? [{ email: input.email.trim().toLowerCase() }] : []),
      ...(input.phone ? [{ phone: input.phone.trim() }] : []),
      ...(input.username ? [{ username: input.username.trim().toLowerCase() }] : []),
    ] })) throw new ConflictException('Member identity already exists.');
    const created = await this.identity.createMember(input, request.user.userId);
    return this.members.findById(created._id).select('-passwordHash').lean().exec();
  }

  @Patch(':id')
  @RequireAccess('member.account.update')
  async update(@Param('id') id: string, @Body() input: UpdateMemberAccountDto) {
    const updated = await this.members.findByIdAndUpdate(id, { $set: input, $inc: { tokenVersion: 1 } }, { returnDocument: 'after', runValidators: true })
      .select('-passwordHash').lean().exec();
    if (!updated) throw new ConflictException('Member account not found.');
    return updated;
  }

  @Post(':id/revoke-sessions')
  @RequireAccess('member.account.update')
  async revoke(@Param('id') id: string) {
    const member = await this.identity.revokeSessions(id);
    return { success: Boolean(member), memberId: id };
  }
}

