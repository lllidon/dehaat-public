import { SetMetadata } from '@nestjs/common';
export const REQUIRED_ACCESS_KEY = 'required_access';
export const RequireAccess = (...permissions: string[]) => SetMetadata(REQUIRED_ACCESS_KEY, permissions);
