import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { LoginPanelUseCase } from './application/use-cases/login-panel.use-case';
import { ACCESS_TOKEN_ISSUER } from './application/ports/access-token-issuer';
import { PANEL_TOKEN_VERIFIER } from './application/ports/panel-token-verifier';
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
import { JwtPanelTokenVerifier } from './infrastructure/security/jwt-panel-token-verifier';
import { RoleRecord, RoleSchema, PermissionRecord, PermissionSchema, RolePermissionRecord, RolePermissionSchema, CustomerRoleRecord, CustomerRoleSchema, RoleRequestRecord, RoleRequestSchema } from './infrastructure/persistence/iam.schema';
import { IamController } from './presentation/http/iam.controller';
import { RoleRecord,RoleSchema,PermissionRecord,PermissionSchema,RolePermissionRecord,RolePermissionSchema,CustomerRoleRecord,CustomerRoleSchema,RoleRequestRecord,RoleRequestSchema } from './infrastructure/persistence/iam.schema';
import { IamController } from './presentation/http/iam.controller';
import { PanelAuthController } from './presentation/http/panel-auth.controller';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forFeature([
      { name: PlatformUserRecord.name, schema: PlatformUserSchema },
      { name: RoleRecord.name, schema: RoleSchema },{ name: PermissionRecord.name, schema: PermissionSchema },{ name: RolePermissionRecord.name, schema: RolePermissionSchema },{ name: CustomerRoleRecord.name, schema: CustomerRoleSchema },{ name: RoleRequestRecord.name, schema: RoleRequestSchema },
      { name: RoleRecord.name, schema: RoleSchema },
      { name: PermissionRecord.name, schema: PermissionSchema },
      { name: RolePermissionRecord.name, schema: RolePermissionSchema },
      { name: CustomerRoleRecord.name, schema: CustomerRoleSchema },
      { name: RoleRequestRecord.name, schema: RoleRequestSchema },
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [PanelAuthController, IamController],
  providers: [
    LoginPanelUseCase,
    MongoosePlatformUserRepository,
    BcryptJsPasswordHasher,
    JwtAccessTokenIssuer,
    JwtPanelTokenVerifier,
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
    {
      provide: PANEL_TOKEN_VERIFIER,
      useExisting: JwtPanelTokenVerifier,
    },
    BootstrapPlatformAdminService,
  ],
  exports: [PANEL_TOKEN_VERIFIER],
})
export class IdentityModule {}
