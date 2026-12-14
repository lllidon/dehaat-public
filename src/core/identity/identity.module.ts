import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { LoginPanelUseCase } from './application/use-cases/login-panel.use-case';
import { MemberIdentityService } from './application/member-identity.service';
import { ACCESS_TOKEN_ISSUER } from './application/ports/access-token-issuer';
import { PANEL_TOKEN_VERIFIER } from './application/ports/panel-token-verifier';
import { PASSWORD_HASHER } from './application/ports/password-hasher';
import { PLATFORM_USER_REPOSITORY } from './application/ports/platform-user.repository';
import { BootstrapPlatformAdminService } from './infrastructure/bootstrap/bootstrap-platform-admin.service';
import { MongoosePlatformUserRepository } from './infrastructure/persistence/mongoose-platform-user.repository';
import { PlatformUserRecord, PlatformUserSchema } from './infrastructure/persistence/platform-user.schema';
import { BcryptJsPasswordHasher } from './infrastructure/security/bcryptjs-password-hasher';
import { JwtAccessTokenIssuer } from './infrastructure/security/jwt-access-token-issuer';
import { JwtPanelTokenVerifier } from './infrastructure/security/jwt-panel-token-verifier';
import { RoleRecord, RoleSchema, PermissionRecord, PermissionSchema, RolePermissionRecord, RolePermissionSchema, CustomerRoleRecord, CustomerRoleSchema, RoleRequestRecord, RoleRequestSchema, StaffAssignmentRecord, StaffAssignmentSchema } from './infrastructure/persistence/iam.schema';
import { MemberAccountRecord, MemberAccountSchema, MemberAuthorizationCodeRecord, MemberAuthorizationCodeSchema, MemberPhoneOtpRecord, MemberPhoneOtpSchema, CapabilityGrantRecord, CapabilityGrantSchema } from './infrastructure/persistence/member-identity.schema';
import { IamController } from './presentation/http/iam.controller';
import { AdminUsersController } from './presentation/http/admin-users.controller';
import { MemberIdentityController } from './presentation/http/member-identity.controller';
import { MemberAccountsController } from './presentation/http/member-accounts.controller';
import { CapabilityGrantsController } from './presentation/http/capability-grants.controller';
import { IntegrationIdentityController } from './presentation/http/integration-identity.controller';
import { MemberAccessGuard } from './presentation/http/guards/member-access.guard';
import { CoreIntegrationGuard } from '../../platform/http/guards/core-integration.guard';
import { CustomerRoleRequestIntegrationController } from './presentation/http/customer-role-request.controller';
import { PanelAuthController } from './presentation/http/panel-auth.controller';
import { OrganizationMembershipRecord, OrganizationMembershipSchema, OrganizationRecord, OrganizationSchema } from '../organization/infrastructure/persistence/organization.schema';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forFeature([
      { name: PlatformUserRecord.name, schema: PlatformUserSchema },
      { name: RoleRecord.name, schema: RoleSchema },
      { name: PermissionRecord.name, schema: PermissionSchema },
      { name: RolePermissionRecord.name, schema: RolePermissionSchema },
      { name: CustomerRoleRecord.name, schema: CustomerRoleSchema },
      { name: RoleRequestRecord.name, schema: RoleRequestSchema },
      { name: StaffAssignmentRecord.name, schema: StaffAssignmentSchema },
      { name: MemberAccountRecord.name, schema: MemberAccountSchema },
      { name: MemberAuthorizationCodeRecord.name, schema: MemberAuthorizationCodeSchema },
      { name: MemberPhoneOtpRecord.name, schema: MemberPhoneOtpSchema },
      { name: CapabilityGrantRecord.name, schema: CapabilityGrantSchema },
      { name: OrganizationMembershipRecord.name, schema: OrganizationMembershipSchema },
      { name: OrganizationRecord.name, schema: OrganizationSchema },
    ]),
    JwtModule.registerAsync({ imports: [ConfigModule], inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }) }),
  ],
  controllers: [PanelAuthController, IamController, AdminUsersController, CustomerRoleRequestIntegrationController, MemberIdentityController, MemberAccountsController, CapabilityGrantsController, IntegrationIdentityController],
  providers: [
    LoginPanelUseCase, MemberIdentityService, MemberAccessGuard,
    MongoosePlatformUserRepository, BcryptJsPasswordHasher, JwtAccessTokenIssuer, JwtPanelTokenVerifier,
    { provide: PLATFORM_USER_REPOSITORY, useExisting: MongoosePlatformUserRepository },
    { provide: PASSWORD_HASHER, useExisting: BcryptJsPasswordHasher },
    { provide: ACCESS_TOKEN_ISSUER, useExisting: JwtAccessTokenIssuer },
    { provide: PANEL_TOKEN_VERIFIER, useExisting: JwtPanelTokenVerifier },
    BootstrapPlatformAdminService, CoreIntegrationGuard,
  ],
  exports: [PANEL_TOKEN_VERIFIER, PASSWORD_HASHER, MemberIdentityService, MemberAccessGuard, MongooseModule],
})
export class IdentityModule {}
