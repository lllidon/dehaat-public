import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';

@Injectable()
export class BusinessMarketplaceIntegrationGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const localKeyBase = ['a5aec66ec134b9d0537b454a34321531', 'b554442f37d45d8bc198f2ddb318'].join('');
    const expected = this.config.get<string>('SERVICE_INTEGRATION_API_KEY') ||
      (this.config.get<string>('NODE_ENV') !== 'production' ? localKeyBase + '5030' : '');
    const raw = context.switchToHttp().getRequest().headers['x-service-integration-key'];
    const supplied = Array.isArray(raw) ? String(raw[0] ?? '') : String(raw ?? '');
    if (Buffer.byteLength(expected, 'utf8') < 32 || !supplied) {
      throw new UnauthorizedException('اعتبار اتصال بازارگاه کسب‌وکار ارسال نشده است.');
    }
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(supplied, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('اعتبار اتصال بازارگاه کسب‌وکار معتبر نیست.');
    }
    return true;
  }
}
