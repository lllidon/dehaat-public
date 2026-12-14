import { ConflictException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model, Types } from 'mongoose';
import { TenantRegistryRecord } from '../infrastructure/persistence/organization.schema';
import { TenantStatus } from '../domain/organization-status';

type BusinessOrganization = {
  _id: Types.ObjectId;
  ownerUserId: Types.ObjectId;
  code: string;
  name: string;
  contact?: { phone?: string; email?: string };
};

@Injectable()
export class BusinessTenantProvisioningService {
  constructor(
    private readonly config: ConfigService,
    @InjectModel(TenantRegistryRecord.name) private readonly tenants: Model<TenantRegistryRecord>,
  ) {}

  async ensureProvisioned(organization: BusinessOrganization, businessCode: string, reviewerId: Types.ObjectId) {
    const normalizedCode = String(businessCode ?? '').trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(normalizedCode)) {
      throw new ConflictException('کد نهایی کسب‌وکار باید دقیقاً چهار حرف انگلیسی باشد.');
    }

    const databaseAlias = 'dehaat_' + normalizedCode.toLowerCase();
    const tenantKey = 'dehaat-' + normalizedCode.toLowerCase();
    let tenant = await this.tenants.findOne({ organizationId: organization._id }).exec();

    if (!tenant) {
      try {
        tenant = await this.tenants.create({
          organizationId: organization._id,
          tenantKey,
          region: 'default',
          databaseAlias,
          schemaVersion: '1',
          status: TenantStatus.PROVISIONING,
          createdBy: reviewerId,
        });
      } catch (error: any) {
        if (error?.code === 11000) {
          throw new ConflictException('کد کسب‌وکار یا نام دیتابیس قبلاً به سازمان دیگری اختصاص یافته است.');
        }
        throw error;
      }
    }

    if (tenant.databaseAlias !== databaseAlias || tenant.tenantKey !== tenantKey) {
      throw new ConflictException('شناسه فضای کاری این کسب‌وکار قبلاً رزرو شده و قابل تغییر نیست.');
    }
    if (tenant.status === TenantStatus.ACTIVE) {
      return { tenantId: String(organization._id), businessCode: normalizedCode, databaseName: databaseAlias };
    }
    if (tenant.status === TenantStatus.SUSPENDED || tenant.status === TenantStatus.DECOMMISSIONED) {
      throw new ConflictException('فضای کاری این کسب‌وکار در وضعیت قابل فعال‌سازی نیست.');
    }

    const endpoint = this.config.get<string>('BUSINESS_API_INTERNAL_URL')?.trim();
    const token = this.config.get<string>('CORE_PROVISIONING_TOKEN')?.trim();
    if (!endpoint || !token) {
      throw new ServiceUnavailableException('اتصال امن Core به سرویس ایجاد دیتابیس Business پیکربندی نشده است. BUSINESS_API_INTERNAL_URL و CORE_PROVISIONING_TOKEN را تنظیم کنید.');
    }

    const payload = {
      tenantId: String(organization._id),
      businessId: String(organization._id),
      businessCode: normalizedCode,
      clusterId: this.config.get<string>('CORE_TENANT_CLUSTER_ID', 'default'),
      databaseName: databaseAlias,
      schemaVersion: 1,
      business: {
        coreMemberId: String(organization.ownerUserId),
        name: organization.name,
        ...(organization.contact?.phone ? { phone: organization.contact.phone } : {}),
        ...(organization.contact?.email ? { email: organization.contact.email } : {}),
      },
    };

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-core-provisioning-token': token,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(60000),
      });
    } catch {
      throw new ServiceUnavailableException('ارتباط با سرویس ایجاد فضای اختصاصی کسب‌وکار برقرار نشد؛ پرونده برای تلاش مجدد در صف باقی ماند.');
    }

    const result = await response.json().catch(() => ({})) as {
      success?: boolean;
      tenantId?: string;
      businessCode?: string;
      databaseName?: string;
      message?: string | string[];
    };
    if (!response.ok || result.success !== true ||
        result.tenantId !== payload.tenantId ||
        String(result.businessCode ?? '').toUpperCase() !== normalizedCode ||
        result.databaseName !== databaseAlias) {
      const detail = Array.isArray(result.message) ? result.message.join('، ') : result.message;
      throw new ServiceUnavailableException(
        detail || 'ایجاد و آماده‌سازی دیتابیس اختصاصی کسب‌وکار ناموفق بود؛ تأیید نهایی تا تکمیل عملیات انجام نمی‌شود.',
      );
    }

    tenant.status = TenantStatus.ACTIVE;
    tenant.provisionedAt = new Date();
    await tenant.save();
    return { tenantId: String(organization._id), businessCode: normalizedCode, databaseName: databaseAlias };
  }
}
