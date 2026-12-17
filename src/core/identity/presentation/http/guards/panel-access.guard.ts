import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { StaffAssignmentRecord } from '../../../infrastructure/persistence/iam.schema';
import {
  PANEL_TOKEN_VERIFIER,
  PanelTokenPayload,
  PanelTokenVerifier,
} from '../../../application/ports/panel-token-verifier';
import { PlatformRole } from '../../../domain/platform-role';
import { REQUIRED_ACCESS_KEY } from './require-access.decorator';
import { REQUIRED_ROLES_KEY } from '../decorators/require-roles.decorator';

export interface PanelPrincipal {
  userId: string;
  roles: PlatformRole[];
  access: string[];
  assignments: Array<{ id: string; zoneId: string; branchId: string | null; roleCode: string; permissions: string[] }>;
}

export interface PanelRequest extends Request {
  user: PanelPrincipal;
}

@Injectable()
export class PanelAccessGuard implements CanActivate {
  constructor(
    @Inject(PANEL_TOKEN_VERIFIER)
    private readonly tokenVerifier: PanelTokenVerifier,
    private readonly reflector: Reflector,
    @InjectModel(StaffAssignmentRecord.name) private readonly assignments: Model<StaffAssignmentRecord>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<PanelRequest>();
    const authorization = request.headers.authorization;

    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('A panel access token is required.');
    }

    const token = authorization.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('A panel access token is required.');
    }

    let payload: PanelTokenPayload;
    try {
      payload = await this.tokenVerifier.verify(token);
    } catch {
      throw new UnauthorizedException('The panel access token is invalid or expired.');
    }

    if (
      !payload.sub ||
      !Array.isArray(payload.roles) ||
      !payload.roles.every((role) => Object.values(PlatformRole).includes(role)) ||
      (payload.access !== undefined && (!Array.isArray(payload.access) || !payload.access.every((permission) => typeof permission === 'string')))
    ) {
      throw new UnauthorizedException('The panel access token is invalid.');
    }

    const now = new Date();
    const staffAssignments = Types.ObjectId.isValid(payload.sub)
      ? await this.assignments.find({
          userId: new Types.ObjectId(payload.sub),
          status: 'active',
          effectiveFrom: { $lte: now },
          $or: [{ effectiveUntil: null }, { effectiveUntil: { $gt: now } }],
        }).lean().exec()
      : [];
    const scopedPermissions = staffAssignments.flatMap((assignment: any) => assignment.permissions ?? []);
    request.user = {
      userId: payload.sub,
      roles: payload.roles,
      access: [...new Set([...(payload.access ?? []), ...scopedPermissions])],
      assignments: staffAssignments.map((assignment: any) => ({
        id: String(assignment._id),
        zoneId: String(assignment.zoneId),
        branchId: assignment.branchId ? String(assignment.branchId) : null,
        roleCode: assignment.roleCode,
        permissions: assignment.permissions ?? [],
      })),
    };

    const requiredRoles =
      this.reflector.getAllAndOverride<PlatformRole[]>(REQUIRED_ROLES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    if (
      requiredRoles.length > 0 &&
      !requiredRoles.some((role) => request.user.roles.includes(role))
    ) {
      throw new ForbiddenException('You do not have permission to perform this action.');
    }

    const requiredAccess = this.reflector.getAllAndOverride<string[]>(REQUIRED_ACCESS_KEY, [context.getHandler(), context.getClass()]) ?? [];
    const isPlatformAdmin = request.user.roles.includes(PlatformRole.PLATFORM_ADMIN);
    const platformAdminWalletAccess = isPlatformAdmin
      && requiredAccess.length === 1
      && ['wallet.read', 'wallet.manage'].includes(requiredAccess[0]);
    if (requiredAccess.length && !request.user.access.includes('*') && !platformAdminWalletAccess && !requiredAccess.every((permission) => request.user.access.includes(permission))) {
      throw new ForbiddenException('You do not have the required permission.');
    }

    return true;
  }
}
