import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { StaffAssignmentRecord } from '../../infrastructure/persistence/iam.schema';
import {
  ACCESS_TOKEN_ISSUER,
  AccessTokenIssuer,
} from '../ports/access-token-issuer';
import { PASSWORD_HASHER, PasswordHasher } from '../ports/password-hasher';
import {
  PLATFORM_USER_REPOSITORY,
  PlatformUserRepository,
} from '../ports/platform-user.repository';
import { InvalidCredentialsError } from '../../domain/identity.errors';
import { AUTH_SESSION_TTL_SECONDS } from '../../session-policy';

export interface LoginPanelInput {
  email: string;
  password: string;
}

@Injectable()
export class LoginPanelUseCase {
  constructor(
    @Inject(PLATFORM_USER_REPOSITORY)
    private readonly users: PlatformUserRepository,
    @Inject(PASSWORD_HASHER)
    private readonly passwordHasher: PasswordHasher,
    @Inject(ACCESS_TOKEN_ISSUER)
    private readonly tokenIssuer: AccessTokenIssuer,
    @InjectModel(StaffAssignmentRecord.name) private readonly assignments: Model<StaffAssignmentRecord>,
  ) {}

  async execute(input: LoginPanelInput) {
    const email = input.email.trim().toLowerCase();
    const user = await this.users.findByEmail(email);

    if (!user || !user.isActive) {
      throw new InvalidCredentialsError();
    }

    const passwordIsValid = await this.passwordHasher.verify(
      input.password,
      user.passwordHash,
    );
    if (!passwordIsValid) {
      throw new InvalidCredentialsError();
    }

    const accessToken = await this.tokenIssuer.issue({
      userId: user.id,
      roles: user.roles,
      access: user.access ?? [],
    });

    const assignmentUserId = Types.ObjectId.isValid(user.id) ? new Types.ObjectId(user.id) : user.id;
    const staffAssignments = await this.assignments.find({userId:assignmentUserId,status:'active',effectiveFrom:{$lte:new Date()},$or:[{effectiveUntil:null},{effectiveUntil:{$gt:new Date()}}]}).lean().exec();

    return {
      accessToken,
      tokenType: 'Bearer' as const,
      expiresIn: AUTH_SESSION_TTL_SECONDS,
      user: {
        id: user.id,
        email: user.email,
        roles: user.roles,
        access: user.access ?? [],
        profile: user.profile ?? {},
        username: user.username,
        assignments: staffAssignments.map((assignment:any)=>({id:String(assignment._id),zoneId:String(assignment.zoneId),branchId:assignment.branchId?String(assignment.branchId):null,roleCode:assignment.roleCode,permissions:assignment.permissions??[]})),
      },
    };
  }
}
