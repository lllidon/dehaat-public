import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PlatformRole } from '../../../domain/platform-role';
import { REQUIRED_ROLES_KEY } from '../decorators/require-roles.decorator';

interface PanelTokenPayload {
  sub: string;
  roles: PlatformRole[];
}

export interface PanelPrincipal {
  userId: string;
  roles: PlatformRole[];
}

export interface PanelRequest extends Request {
  user: PanelPrincipal;
}

@Injectable()
export class PanelAccessGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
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
      payload = await this.jwt.verifyAsync<PanelTokenPayload>(token, {
        audience: 'panel',
        issuer: 'dehaat-core',
      });
    } catch {
      throw new UnauthorizedException('The panel access token is invalid or expired.');
    }

    if (
      !payload.sub ||
      !Array.isArray(payload.roles) ||
      !payload.roles.every((role) => Object.values(PlatformRole).includes(role))
    ) {
      throw new UnauthorizedException('The panel access token is invalid.');
    }

    request.user = {
      userId: payload.sub,
      roles: payload.roles,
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

    return true;
  }
}
