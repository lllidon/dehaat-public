import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { BusinessPermissionsGuard } from './business-permissions.guard';
import { TenantAccessGuard } from './tenant-access.guard';

@Global()
@Module({
  imports: [
    CoreIntegrationModule,
    TenancyModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('BUSINESS_JWT_SECRET') ?? 'AUTH_DISABLED_SET_BUSINESS_JWT_SECRET',
        signOptions: { algorithm: 'HS256' as const },
      }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }]),
  ],
  controllers: [AuthController],
  providers: [AuthService, TenantAccessGuard, BusinessPermissionsGuard],
  exports: [AuthService, TenantAccessGuard, BusinessPermissionsGuard, JwtModule],
})
export class AuthModule {}
