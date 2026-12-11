import { PlatformRole } from '../../domain/platform-role';

export const ACCESS_TOKEN_ISSUER = Symbol('ACCESS_TOKEN_ISSUER');

export interface AccessTokenIssuer {
  issue(input: { userId: string; roles: PlatformRole[]; access?: string[] }): Promise<string>;
}
