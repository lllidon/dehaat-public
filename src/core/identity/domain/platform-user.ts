import { PlatformRole } from './platform-role';

export interface PlatformUser {
  id: string;
  email: string;
  passwordHash: string;
  roles: PlatformRole[];
  isActive: boolean;
  createdAt: Date;
}

export interface CreatePlatformUserInput {
  email: string;
  passwordHash: string;
  roles: PlatformRole[];
  isActive: boolean;
}
