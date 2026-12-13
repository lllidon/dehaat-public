import { Module } from '@nestjs/common';
import { CoreIdentityClient } from './core-identity.client';
import { MemberAuthGuard } from './member-auth.guard';

@Module({
  providers: [CoreIdentityClient, MemberAuthGuard],
  exports: [CoreIdentityClient, MemberAuthGuard],
})
export class CoreIdentityModule {}
