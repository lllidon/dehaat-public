import { SetMetadata } from '@nestjs/common';
import { PlatformRole } from '../../../domain/platform-role';

export const REQUIRED_ROLES_KEY = 'dehaat:required-roles';

export const RequireRoles = (...roles: PlatformRole[]) =>
  SetMetadata(REQUIRED_ROLES_KEY, roles);
