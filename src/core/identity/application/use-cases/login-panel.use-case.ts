import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_TOKEN_ISSUER,
  AccessTokenIssuer,
} from '../ports/access-token-issuer';
import { PASSWORD_HASHER, PasswordHasher } from '../ports/password-hasher';
import {
  PLATFORM_USER_REPOSITORY,
  PlatformUserRepository,
} from '../ports/platform-user.repository';
import { InvalidCredentialsError } from '../../domain/identity.errors';

export interface LoginPanelInput {
  email: string;
  password: string;
}

@Injectable()
export class LoginPanelUseCase {
  constructor(
    @Inject(PLATFORM_USER_REPOSITORY)
    private readonly users: PlatformUserRepository,
    @Inject(PASSWORD_HASHER)
    private readonly passwordHasher: PasswordHasher,
    @Inject(ACCESS_TOKEN_ISSUER)
    private readonly tokenIssuer: AccessTokenIssuer,
  ) {}

  async execute(input: LoginPanelInput) {
    const email = input.email.trim().toLowerCase();
    const user = await this.users.findByEmail(email);

    if (!user || !user.isActive) {
      throw new InvalidCredentialsError();
    }

    const passwordIsValid = await this.passwordHasher.verify(
      input.password,
      user.passwordHash,
    );
    if (!passwordIsValid) {
      throw new InvalidCredentialsError();
    }

    const accessToken = await this.tokenIssuer.issue({
      userId: user.id,
      roles: user.roles,
      access: user.access ?? [],
    });

    return {
      accessToken,
      tokenType: 'Bearer' as const,
      expiresIn: 900,
      user: {
        id: user.id,
        email: user.email,
        roles: user.roles,
        access: user.access ?? [],
        profile: user.profile ?? {},
        username: user.username,
        username: user.username,
        access: user.access ?? [],
        profile: user.profile ?? {},
      },
    };
  }
}
