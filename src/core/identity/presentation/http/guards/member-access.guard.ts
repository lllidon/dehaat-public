import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { MemberIdentityService, MemberPrincipal } from '../../../application/member-identity.service';
import type { Request } from 'express';

export interface MemberRequest extends Request { member: MemberPrincipal; }

@Injectable()
export class MemberAccessGuard implements CanActivate {
  constructor(private readonly identity: MemberIdentityService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<any>();
    const token = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw new UnauthorizedException('Member access token is required.');
    request.member = await this.identity.verifyMemberToken(token, ['dehaat-business-api', 'dehaat-service-api']);
    return true;
  }
}
