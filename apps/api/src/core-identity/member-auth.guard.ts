import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { CoreIdentityClient, CoreMemberPrincipal } from './core-identity.client';

export interface ServiceMemberRequest {
  headers: { authorization?: string };
  member: CoreMemberPrincipal;
  body: unknown;
  params: Record<string, string>;
  query: Record<string, string | undefined>;
}

@Injectable()
export class MemberAuthGuard implements CanActivate {
  constructor(private readonly identity: CoreIdentityClient) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<ServiceMemberRequest>();
    const token = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw new UnauthorizedException('ورود با حساب مرکزی دهات الزامی است.');
    request.member = await this.identity.introspect(token);
    await this.identity.assertCapability(request.member.sub, 'service.workspace.access');
    return true;
  }
}
