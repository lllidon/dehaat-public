import { PlatformRole } from './platform-role';

export interface PlatformUser {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  username?: string;
  emailVerifiedAt?: Date | null;
  phoneVerifiedAt?: Date | null;
  lastLoginAt?: Date | null;
  passwordChangedAt?: Date | null;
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
