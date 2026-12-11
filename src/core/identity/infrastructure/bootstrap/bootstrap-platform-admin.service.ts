import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PASSWORD_HASHER, PasswordHasher } from '../../application/ports/password-hasher';
import {
  PLATFORM_USER_REPOSITORY,
  PlatformUserRepository,
} from '../../application/ports/platform-user.repository';
import { PlatformRole } from '../../domain/platform-role';

@Injectable()
export class BootstrapPlatformAdminService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BootstrapPlatformAdminService.name);

  constructor(
    private readonly config: ConfigService,
    @Inject(PLATFORM_USER_REPOSITORY)
    private readonly users: PlatformUserRepository,
    @Inject(PASSWORD_HASHER)
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const email = this.config.get<string>('BOOTSTRAP_ADMIN_EMAIL', '').trim();
    const password = this.config.get<string>('BOOTSTRAP_ADMIN_PASSWORD', '');

    if (!email || !password) return;
    if (!this.users.count || await this.users.count() !== 0) return;

    const existingUser = await this.users.findByEmail(email);
    if (existingUser) {
      this.logger.log('Bootstrap administrator already exists; no account changes were made.');
      return;
    }

    await this.users.create({
      email,
      username: 'milad',
      access: ['*'],
      profile: { displayName: 'Milad', locale: 'fa-IR' },
      passwordHash: await this.passwordHasher.hash(password),
      roles: [PlatformRole.PLATFORM_ADMIN],
      isActive: true,
    });

    this.logger.warn('Initial platform administrator created from bootstrap environment settings.');
  }
}
