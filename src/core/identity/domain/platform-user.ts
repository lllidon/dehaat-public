import { PlatformRole } from './platform-role';

export interface PlatformUserProfile { displayName?: string; avatarUrl?: string; locale?: string; }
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
  access?: string[];
  profile?: PlatformUserProfile;
  passwordHash: string;
  roles: PlatformRole[];
  isActive: boolean;
  createdAt: Date;
}

export interface CreatePlatformUserInput {
  email: string;
  username?: string;
  access?: string[];
  profile?: PlatformUserProfile;
  passwordHash: string;
  roles: PlatformRole[];
  isActive: boolean;
}
