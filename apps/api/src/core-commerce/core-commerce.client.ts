import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class CoreCommerceClient {
  constructor(private readonly config: ConfigService) {}

  private get baseUrl() { return this.config.getOrThrow<string>('CORE_API_URL').replace(/\/+$/, ''); }
  private get integrationKey() { return this.config.getOrThrow<string>('CORE_INTEGRATION_API_KEY'); }

  private async request<T = any>(path: string, method = 'GET', body?: Record<string, unknown>): Promise<T> {
    let response: Response;
    try {
      response = await fetch(this.baseUrl + path, {
        method,
        headers: {
          Accept: 'application/json',
          'x-core-integration-key': this.integrationKey,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(10000),
        cache: 'no-store',
      });
    } catch {
      throw new ServiceUnavailableException('ارتباط با هسته مرکزی دهات برقرار نشد.');
    }
    const payload = await response.json().catch(() => ({})) as any;
    if (response.status === 400) throw new BadRequestException(payload?.message ?? 'درخواست ارسالی به هسته مرکزی معتبر نیست.');
    if (response.status === 403) throw new ForbiddenException(payload?.message ?? 'دسترسی به اطلاعات هسته مرکزی مجاز نیست.');
    if (response.status === 404) throw new NotFoundException(payload?.message ?? 'اطلاعات در هسته مرکزی پیدا نشد.');
    if (response.status === 409) throw new ConflictException(payload?.message ?? 'وضعیت اطلاعات در هسته مرکزی تغییر کرده است.');
    if (!response.ok) throw new ServiceUnavailableException(payload?.message ?? 'پاسخ هسته مرکزی معتبر نیست.');
    return payload as T;
  }

  listSellerOrders(organizationId: string, limit = 100) {
    return this.request(
      '/integration/orders/seller/' + encodeURIComponent(organizationId) + '?limit=' + encodeURIComponent(String(limit)),
    );
  }

  getSellerOrder(organizationId: string, orderCode: string) {
    return this.request(
      '/integration/orders/seller/' + encodeURIComponent(organizationId) + '/' + encodeURIComponent(orderCode),
    );
  }

  updateSellerOrderStatus(
    organizationId: string,
    orderCode: string,
    input: { toStatus: string; idempotencyKey: string; reason?: string },
  ) {
    return this.request(
      '/integration/orders/seller/' + encodeURIComponent(organizationId) + '/' + encodeURIComponent(orderCode) + '/status',
      'POST',
      input,
    );
  }

  async getOrCreateOrganizationWallet(organizationId: string, currencyCode = 'KARSA') {
    const path = '/integration/wallets/owner/organization/' + encodeURIComponent(organizationId) + '/' + encodeURIComponent(currencyCode);
    try {
      return await this.request(path);
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
    }
    try {
      return await this.request('/integration/wallets', 'POST', {
        ownerType: 'organization',
        ownerId: organizationId,
        currencyCode,
      });
    } catch (error) {
      if (!(error instanceof ConflictException)) throw error;
      return this.request(path);
    }
  }

  getWalletTransactions(walletId: string, limit = 100) {
    return this.request(
      '/integration/wallets/' + encodeURIComponent(walletId) + '/transactions?limit=' + encodeURIComponent(String(limit)),
    );
  }

  getWalletWithdrawals(walletId: string, limit = 100) {
    return this.request(
      '/integration/wallets/' + encodeURIComponent(walletId) + '/withdrawals?limit=' + encodeURIComponent(String(limit)),
    );
  }

  requestWalletWithdrawal(walletId: string, input: {
    amountMinor: number;
    idempotencyKey: string;
    destination?: string;
    customerNote?: string;
  }) {
    return this.request(
      '/integration/wallets/' + encodeURIComponent(walletId) + '/withdrawals',
      'POST',
      input,
    );
  }
}
