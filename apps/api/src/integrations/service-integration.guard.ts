import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';

@Injectable()
export class ServiceIntegrationGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}
  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('SERVICE_INTEGRATION_API_KEY') ?? '';
    const supplied = context.switchToHttp().getRequest().headers['x-service-integration-key'] as string | undefined;
    if (!expected || !supplied) throw new UnauthorizedException('Service integration credential is required.');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(supplied, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException('Invalid service integration credential.');
    return true;
  }
}
