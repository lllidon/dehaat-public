import { Injectable, ServiceUnavailableException, UnauthorizedException, NotFoundException, ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { TenantDatabaseDescriptor } from '../tenancy/interfaces/tenant-database-descriptor.interface';
import { CreateBusinessServiceRequestDto } from './service-request.dto';

@Injectable()
export class ServiceIntegrationService {
  constructor(private readonly config: ConfigService) {}

  private settings() {
    const baseUrl = this.config.get<string>('SERVICE_API_URL')?.replace(/\/+$/, '');
    const key = this.config.get<string>('SERVICE_INTEGRATION_API_KEY');
    if (!baseUrl || !key) throw new ServiceUnavailableException('اتصال به سامانه سرویس‌دهندگان پیکربندی نشده است.');
    return { baseUrl, key };
  }

  async createRequest(tenant: TenantDatabaseDescriptor, input: CreateBusinessServiceRequestDto) {
    const { baseUrl, key } = this.settings();
    let response: Response;
    try {
      response = await fetch(baseUrl + '/integration/requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-service-integration-key': key },
        body: JSON.stringify({
          ...input,
          requesterOrganizationId: tenant.businessId,
          sourceSystem: 'business',
          sourceReference: input.sourceReference,
          idempotencyKey: createHash('sha256').update(tenant.businessId + ':' + input.idempotencyKey).digest('hex'),
        }),
        signal: AbortSignal.timeout(8000),
      });
    } catch { throw new ServiceUnavailableException('سامانه سرویس‌دهندگان در دسترس نیست.'); }
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401) throw new UnauthorizedException('اعتبار اتصال Business به Service معتبر نیست.');
    if (!response.ok) throw new ServiceUnavailableException('ثبت درخواست خدمت ناموفق بود.');
    return payload;
  }

  async acceptQuote(tenant: TenantDatabaseDescriptor, id: string, assignmentId: string) {
    const { baseUrl, key } = this.settings();
    let response: Response;
    try {
      response = await fetch(baseUrl + '/integration/requests/' + encodeURIComponent(id) + '/accept-quote', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-service-integration-key': key },
        body: JSON.stringify({ assignmentId, requesterOrganizationId: tenant.businessId }),
        signal: AbortSignal.timeout(8000),
      });
    } catch { throw new ServiceUnavailableException('سامانه سرویس‌دهندگان در دسترس نیست.'); }
    const payload = await response.json().catch(() => ({}));
    if (response.status === 404) throw new NotFoundException('درخواست یا پیشنهاد قیمت پیدا نشد.');
    if (response.status === 409) throw new ConflictException('این پیشنهاد دیگر قابل انتخاب نیست؛ وضعیت درخواست را تازه‌سازی کنید.');
    if (response.status === 401) throw new UnauthorizedException('اعتبار اتصال Business به Service معتبر نیست.');
    if (!response.ok) throw new ServiceUnavailableException('انتخاب پیشنهاد قیمت ناموفق بود.');
    return payload;
  }

  async getRequest(tenant: TenantDatabaseDescriptor, id: string) {
    const { baseUrl, key } = this.settings();
    let response: Response;
    try {
      const url = new URL(baseUrl + '/integration/requests/' + encodeURIComponent(id));
      url.searchParams.set('requesterOrganizationId', tenant.businessId);
      response = await fetch(url, { headers: { 'x-service-integration-key': key }, signal: AbortSignal.timeout(7000) });
    } catch { throw new ServiceUnavailableException('سامانه سرویس‌دهندگان در دسترس نیست.'); }
    if (response.status === 404) throw new NotFoundException('درخواست خدمت پیدا نشد.');
    if (!response.ok) throw new ServiceUnavailableException('دریافت وضعیت درخواست خدمت ناموفق بود.');
    return response.json();
  }
}
