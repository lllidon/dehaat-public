import { Body, Controller, Get, Headers, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberIdentityService } from '../../application/member-identity.service';
import { MemberLoginDto, MemberTokenDto } from './dto/member-identity.dto';
import { MemberAccessGuard } from './guards/member-access.guard';

@ApiTags('Member Identity')
@Controller('identity')
export class MemberIdentityController {
  constructor(private readonly identity: MemberIdentityService) {}

  @Post('member/login')
  @ApiOperation({ summary: 'Authenticate a member and issue a short-lived PKCE authorization code.' })
  login(@Body() input: MemberLoginDto) { return this.identity.login(input); }

  @Post('token')
  @ApiOperation({ summary: 'Exchange a one-time authorization code using PKCE S256.' })
  token(@Body() input: MemberTokenDto) { return this.identity.exchange(input); }

  @Get('member/me')
  @UseGuards(MemberAccessGuard)
  @ApiOperation({ summary: 'Return the current member identity.' })
  me(@Req() request: any) { return { id: request.member.sub, name: request.member.name, email: request.member.email, phone: request.member.phone, audience: request.member.audience, scope: request.member.scope }; }
}
