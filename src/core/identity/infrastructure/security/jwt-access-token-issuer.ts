import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AccessTokenIssuer } from '../../application/ports/access-token-issuer';
import { PlatformRole } from '../../domain/platform-role';
import { AUTH_SESSION_TTL_SECONDS } from '../../session-policy';

@Injectable()
export class JwtAccessTokenIssuer implements AccessTokenIssuer {
  constructor(private readonly jwt: JwtService) {}

  issue(input: { userId: string; roles: PlatformRole[]; access?: string[] }): Promise<string> {
    return this.jwt.signAsync(
      {
        sub: input.userId,
        roles: input.roles,
        access: input.access ?? [],
      },
      {
        audience: 'panel',
        issuer: 'dehaat-core',
        expiresIn: AUTH_SESSION_TTL_SECONDS,
      },
    );
  }
}
