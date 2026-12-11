import { CreatePlatformUserInput, PlatformUser } from '../../domain/platform-user';

export const PLATFORM_USER_REPOSITORY = Symbol('PLATFORM_USER_REPOSITORY');

export interface PlatformUserRepository {
  findByEmail(email: string): Promise<PlatformUser | null>;
  create(input: CreatePlatformUserInput): Promise<PlatformUser>;
}
