import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
@Injectable()
export class CoreIntegrationGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}
  canActivate(context: ExecutionContext): boolean {
    const expected=this.config.get<string>('CORE_INTEGRATION_API_KEY')??'';
    const supplied=context.switchToHttp().getRequest<Request>().header('x-core-integration-key')??'';
    if(!expected||!supplied) throw new UnauthorizedException('A service integration credential is required.');
    const a=Buffer.from(expected,'utf8'),b=Buffer.from(supplied,'utf8');
    if(a.length!==b.length||!timingSafeEqual(a,b)) throw new UnauthorizedException('Invalid service integration credential.');
    return true;
  }
}
