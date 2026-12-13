import { Injectable, ServiceUnavailableException, UnauthorizedException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class ServiceProviderReviewService {
  constructor(private readonly config: ConfigService) {}

  private settings() {
    const baseUrl = this.config.get<string>('SERVICE_API_URL')?.replace(/\/+$/, '');
    const key = this.config.get<string>('SERVICE_INTEGRATION_API_KEY');
    if (!baseUrl || !key) throw new ServiceUnavailableException('اتصال به سامانه سرویس‌دهندگان پیکربندی نشده است.');
    return { baseUrl, key };
  }

  async list(status = 'pending_review') {
    const { baseUrl, key } = this.settings();
    let response: Response;
    try {
      const url = new URL(baseUrl + '/integration/providers');
      url.searchParams.set('status', status);
      response = await fetch(url, { headers: { 'x-service-integration-key': key }, signal: AbortSignal.timeout(7000), cache: 'no-store' });
    } catch { throw new ServiceUnavailableException('سامانه سرویس‌دهندگان در دسترس نیست.'); }
    if (response.status === 401) throw new UnauthorizedException('کلید اتصال به سامانه سرویس‌دهندگان معتبر نیست.');
    if (!response.ok) throw new ServiceUnavailableException('دریافت پرونده سرویس‌دهندگان ناموفق بود.');
    return response.json();
  }

  async review(profileId: string, decision: 'approved' | 'rejected', note?: string) {
    const { baseUrl, key } = this.settings();
    let response: Response;
    try {
      response = await fetch(baseUrl + '/integration/providers/' + encodeURIComponent(profileId) + '/review', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-service-integration-key': key },
        body: JSON.stringify({ decision, ...(note ? { note } : {}) }), signal: AbortSignal.timeout(7000),
      });
    } catch { throw new ServiceUnavailableException('سامانه سرویس‌دهندگان در دسترس نیست.'); }
    if (response.status === 404) throw new NotFoundException('پرونده سرویس‌دهنده پیدا نشد.');
    if (response.status === 401) throw new UnauthorizedException('کلید اتصال به سامانه سرویس‌دهندگان معتبر نیست.');
    if (!response.ok) throw new ServiceUnavailableException('ثبت نتیجه بررسی سرویس‌دهنده ناموفق بود.');
    return response.json();
  }
}
