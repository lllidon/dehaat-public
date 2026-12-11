import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { LoginPanelUseCase } from './application/use-cases/login-panel.use-case';
import { ACCESS_TOKEN_ISSUER } from './application/ports/access-token-issuer';
import { PASSWORD_HASHER } from './application/ports/password-hasher';
import { PLATFORM_USER_REPOSITORY } from './application/ports/platform-user.repository';
import { BootstrapPlatformAdminService } from './infrastructure/bootstrap/bootstrap-platform-admin.service';
import { MongoosePlatformUserRepository } from './infrastructure/persistence/mongoose-platform-user.repository';
import {
  PlatformUserRecord,
  PlatformUserSchema,
} from './infrastructure/persistence/platform-user.schema';
import { BcryptJsPasswordHasher } from './infrastructure/security/bcryptjs-password-hasher';
import { JwtAccessTokenIssuer } from './infrastructure/security/jwt-access-token-issuer';
import { PanelAuthController } from './presentation/http/panel-auth.controller';
import { PanelAccessGuard } from './presentation/http/guards/panel-access.guard';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forFeature([
      { name: PlatformUserRecord.name, schema: PlatformUserSchema },
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [PanelAuthController],
  providers: [
    LoginPanelUseCase,
    MongoosePlatformUserRepository,
    BcryptJsPasswordHasher,
    JwtAccessTokenIssuer,
    {
      provide: PLATFORM_USER_REPOSITORY,
      useExisting: MongoosePlatformUserRepository,
    },
    {
      provide: PASSWORD_HASHER,
      useExisting: BcryptJsPasswordHasher,
    },
    {
      provide: ACCESS_TOKEN_ISSUER,
      useExisting: JwtAccessTokenIssuer,
    },
    BootstrapPlatformAdminService,
    PanelAccessGuard,
  ],
  exports: [PanelAccessGuard, JwtModule],
})
export class IdentityModule {}
