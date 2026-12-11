import { CreatePlatformUserInput, PlatformUser } from '../../domain/platform-user';

export const PLATFORM_USER_REPOSITORY = Symbol('PLATFORM_USER_REPOSITORY');

export interface PlatformUserRepository {
  findByEmail(email: string): Promise<PlatformUser | null>;
  count?(): Promise<number>;
  create(input: CreatePlatformUserInput): Promise<PlatformUser>;
}
