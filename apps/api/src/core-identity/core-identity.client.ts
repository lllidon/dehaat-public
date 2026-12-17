import { ForbiddenException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface CoreMemberPrincipal {
  sub: string;
  clientId: string;
  audience: string;
  scope: string[];
  name?: string;
  email?: string;
  phone?: string;
}

@Injectable()
export class CoreIdentityClient {
  constructor(private readonly config: ConfigService) {}

  private get baseUrl() { return this.config.getOrThrow<string>('CORE_API_URL').replace(/\/+$/, ''); }
  private get integrationKey() { return this.config.getOrThrow<string>('CORE_INTEGRATION_API_KEY'); }

  async introspect(token: string): Promise<CoreMemberPrincipal> {
    let response: Response;
    try {
      response = await fetch(this.baseUrl + '/integration/identity/introspect', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-core-integration-key': this.integrationKey },
        body: JSON.stringify({ token, audience: 'dehaat-service-api' }),
        signal: AbortSignal.timeout(6000),
        cache: 'no-store',
      });
    } catch { throw new ServiceUnavailableException('سرویس هویت مرکزی در دسترس نیست.'); }
    const payload = await response.json().catch(() => ({})) as any;
    if (response.status === 401) throw new UnauthorizedException('نشست مرکزی معتبر نیست یا منقضی شده است.');
    if (!response.ok || payload.active !== true || typeof payload.sub !== 'string') {
      throw new ServiceUnavailableException('اعتبارسنجی هویت مرکزی ناموفق بود.');
    }
    return {
      sub: payload.sub, clientId: payload.clientId, audience: payload.audience,
      scope: Array.isArray(payload.scope) ? payload.scope : [],
      name: payload.name, email: payload.email, phone: payload.phone,
    };
  }

  async hasCapability(subjectId: string, capability: string, organizationId?: string): Promise<boolean> {
    let response: Response;
    try {
      response = await fetch(this.baseUrl + '/integration/identity/capabilities/check', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-core-integration-key': this.integrationKey },
        body: JSON.stringify({ subjectId, capability, ...(organizationId ? { organizationId } : {}) }),
        signal: AbortSignal.timeout(6000),
        cache: 'no-store',
      });
    } catch { throw new ServiceUnavailableException('بررسی مجوز مرکزی در دسترس نیست.'); }
    if (!response.ok) throw new ServiceUnavailableException('بررسی مجوز مرکزی ناموفق بود.');
    const payload = await response.json().catch(() => ({})) as { allowed?: boolean };
    return payload.allowed === true;
  }

  async getProducerAuthorization(subjectId: string, organizationId: string): Promise<{
    isProducer: boolean; approved: boolean; requestStatus?: string | null; productCategoryCodes: string[];
    productCategories: Array<{ code: string; name: string }>;
  }> {
    const url = this.baseUrl + '/integration/account-upgrades/producer-authorization/' +
      encodeURIComponent(organizationId) + '?memberId=' + encodeURIComponent(subjectId);
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { 'x-core-integration-key': this.integrationKey },
        signal: AbortSignal.timeout(6000),
        cache: 'no-store',
      });
    } catch { throw new ServiceUnavailableException('دریافت دسته‌بندی‌های مجاز تولیدکننده از هسته مرکزی ناموفق بود.'); }
    const payload = await response.json().catch(() => ({})) as any;
    if (response.status === 400) throw new ForbiddenException(typeof payload.message === 'string' ? payload.message : 'شناسه سازمان یا عضو معتبر نیست.');
    if (response.status === 401 || response.status === 403) throw new ForbiddenException(typeof payload.message === 'string' ? payload.message : 'دسترسی به اطلاعات مجوز تولیدکننده مجاز نیست.');
    if (!response.ok) throw new ServiceUnavailableException('دریافت مجوز تولیدکننده از هسته مرکزی ناموفق بود.');
    return {
      isProducer: payload.isProducer === true,
      approved: payload.approved === true,
      requestStatus: typeof payload.requestStatus === 'string' ? payload.requestStatus : null,
      productCategoryCodes: Array.isArray(payload.productCategoryCodes)
        ? payload.productCategoryCodes.map((code: unknown) => String(code).toUpperCase())
        : [],
      productCategories: Array.isArray(payload.productCategories)
        ? payload.productCategories.map((item: any) => ({ code: String(item.code ?? ''), name: String(item.name ?? item.code ?? '') }))
        : [],
    };
  }

  async getCatalogCollection(collection: 'categories' | 'products', query: Record<string, string> = {}): Promise<{ items: any[]; pages?: number }> {
    const url = new URL(this.baseUrl + '/internal/catalog/' + collection);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    let response: Response;
    try {
      response = await fetch(url.toString(), {
        headers: { 'x-core-integration-key': this.integrationKey },
        signal: AbortSignal.timeout(7000),
        cache: 'no-store',
      });
    } catch { throw new ServiceUnavailableException('دریافت کاتالوگ محصولات از هسته مرکزی ناموفق بود.'); }
    const payload = await response.json().catch(() => ({})) as any;
    if (response.status === 401 || response.status === 403) {
      throw new ServiceUnavailableException('دسترسی سرویس‌دهندگان به کاتالوگ مرکزی تنظیم نشده است.');
    }
    if (!response.ok || !Array.isArray(payload.items)) {
      throw new ServiceUnavailableException('پاسخ کاتالوگ مرکزی معتبر نیست.');
    }
    return { items: payload.items, pages: Number(payload.pages) || 1 };
  }

  async getOrganizationSummary(organizationId: string): Promise<{
    organizationId: string; name: string; code: string; type: string;
    location?: { city?: string; province?: string; address?: string; latitude?: number; longitude?: number };
  } | null> {
    if (!/^[a-f\d]{24}$/i.test(organizationId ?? '')) return null;
    let response: Response;
    try {
      response = await fetch(this.baseUrl + '/integration/business-tenants/' +
        encodeURIComponent(organizationId) + '/summary', {
        headers: { 'x-core-integration-key': this.integrationKey },
        signal: AbortSignal.timeout(6000),
        cache: 'no-store',
      });
    } catch {
      throw new ServiceUnavailableException('دریافت مشخصات سازمان عرضه‌کننده از هسته مرکزی ناموفق بود.');
    }
    if (response.status === 403 || response.status === 404) return null;
    const payload = await response.json().catch(() => ({})) as any;
    if (!response.ok || typeof payload.name !== 'string') {
      throw new ServiceUnavailableException('پاسخ مشخصات سازمان عرضه‌کننده از هسته مرکزی معتبر نیست.');
    }
    return {
      organizationId: String(payload.organizationId ?? organizationId),
      name: payload.name,
      code: String(payload.code ?? ''),
      type: String(payload.type ?? ''),
      ...(payload.location && typeof payload.location === 'object' ? { location: payload.location } : {}),
    };
  }

  async getProducerLocations(organizationIds: string[]): Promise<Record<string, Array<{
    name: string; provinceCode?: string; cityCode?: string; latitude: number; longitude: number;
  }>>> {
    const result: Record<string, Array<{
      name: string; provinceCode?: string; cityCode?: string; latitude: number; longitude: number;
    }>> = {};
    const validIds = [...new Set(organizationIds.filter(id => /^[a-f\\d]{24}$/i.test(id)))];
    for (let index = 0; index < validIds.length; index += 100) {
      const batch = validIds.slice(index, index + 100);
      const url = this.baseUrl + '/integration/producer-profiles/public-locations?organizationIds=' +
        encodeURIComponent(batch.join(','));
      try {
        const response = await fetch(url, {
          headers: { 'x-core-integration-key': this.integrationKey },
          signal: AbortSignal.timeout(7000),
          cache: 'no-store',
        });
        if (!response.ok) continue;
        const payload = await response.json().catch(() => ({})) as any;
        if (!Array.isArray(payload.items)) continue;
        for (const item of payload.items) {
          const organizationId = String(item?.organizationId ?? '');
          if (!batch.includes(organizationId) || !Array.isArray(item?.sites)) continue;
          const sites = item.sites.flatMap((site: any) => {
            const latitude = Number(site?.latitude);
            const longitude = Number(site?.longitude);
            if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
                !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return [];
            return [{
              name: String(site?.name ?? 'محل تولید'),
              ...(site?.provinceCode ? { provinceCode: String(site.provinceCode) } : {}),
              ...(site?.cityCode ? { cityCode: String(site.cityCode) } : {}),
              latitude,
              longitude,
            }];
          });
          if (sites.length) result[organizationId] = sites;
        }
      } catch {
        // Delivery distance is optional; the organization address remains a fallback.
      }
    }
    return result;
  }

  async assertCapability(subjectId: string, capability: string, organizationId?: string): Promise<void> {
    if (!await this.hasCapability(subjectId, capability, organizationId)) {
      throw new ForbiddenException('برای این عملیات مجوز خدماتی معتبر ندارید.');
    }
  }
}
