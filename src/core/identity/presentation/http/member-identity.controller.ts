import { Body, Controller, Get, Header, Post, Query, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { IsString, Length, MaxLength } from 'class-validator';
import { ConfigService } from '@nestjs/config';
import { MemberIdentityService } from '../../application/member-identity.service';
import { AUTH_SESSION_TTL_MILLISECONDS, AUTH_SESSION_TTL_SECONDS } from '../../session-policy';
import { MemberLoginDto, MemberTokenDto } from './dto/member-identity.dto';
import { MemberAccessGuard } from './guards/member-access.guard';

class MemberBrowserSessionDto {
  @IsString() @Length(3, 254) identifier!: string;
  @IsString() @Length(1, 128) password!: string;
}
const COOKIE_NAME = 'dehaat_member_session';
const COOKIE_PATH = '/api/identity/member';
function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.cookie;
  if (!raw) return undefined;
  const item = raw.split(';').map(value => value.trim()).find(value => value.startsWith(name + '='));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : undefined;
}

@ApiTags('Member Identity')
@Controller('identity')
export class MemberIdentityController {
  constructor(private readonly identity: MemberIdentityService, private readonly config: ConfigService) {}

  @Post('member/login')
  @ApiOperation({ summary: 'Authenticate a member and issue a short-lived PKCE authorization code.' })
  login(@Body() input: MemberLoginDto) { return this.identity.login(input); }

  @Post('member/session')
  @Header('Cache-Control', 'no-store')
  async createBrowserSession(@Body() input: MemberBrowserSessionDto, @Res({ passthrough: true }) response: Response) {
    const result = await this.identity.createBrowserSession(input.identifier, input.password);
    response.cookie(COOKIE_NAME, result.sessionToken, {
      httpOnly: true, secure: this.config.get<string>('NODE_ENV') === 'production',
      sameSite: 'lax', path: COOKIE_PATH, maxAge: AUTH_SESSION_TTL_MILLISECONDS,
    });
    return { member: result.member, expiresIn: AUTH_SESSION_TTL_SECONDS };
  }

  @Get('member/session')
  @Header('Cache-Control', 'no-store')
  currentBrowserSession(@Req() request: Request) {
    const token = readCookie(request, COOKIE_NAME);
    if (!token) return this.identity.getBrowserSession('');
    return this.identity.getBrowserSession(token);
  }

  @Post('member/logout')
  logout(@Res({ passthrough: true }) response: Response) {
    response.clearCookie(COOKIE_NAME, { httpOnly: true, secure: this.config.get<string>('NODE_ENV') === 'production', sameSite: 'lax', path: COOKIE_PATH });
    return { success: true };
  }

  @Get('member/authorize')
  @Header('Cache-Control', 'no-store')
  async authorize(
    @Req() request: Request, @Res() response: Response,
    @Query('clientId') clientId: string, @Query('redirectUri') redirectUri: string,
    @Query('codeChallenge') codeChallenge: string, @Query('state') state: string,
    @Query('scope') scope?: string,
  ) {
    const token = readCookie(request, COOKIE_NAME);
    if (!token) throw new UnauthorizedException('ابتدا وارد حساب مرکزی دهات شوید.');
    const result = await this.identity.authorizeBrowserSession(token, { clientId, redirectUri, codeChallenge, state, scope });
    const target = new URL(result.redirectUri);
    target.searchParams.set('code', result.code);
    target.searchParams.set('state', result.state);
    return response.redirect(302, target.toString());
  }

  @Post('token')
  @ApiOperation({ summary: 'Exchange a one-time authorization code using PKCE S256.' })
  token(@Body() input: MemberTokenDto) { return this.identity.exchange(input); }

  @Get('member/me')
  @UseGuards(MemberAccessGuard)
  @ApiOperation({ summary: 'Return the current member identity.' })
  me(@Req() request: any) { return { id: request.member.sub, name: request.member.name, email: request.member.email, phone: request.member.phone, audience: request.member.audience, scope: request.member.scope }; }
}
