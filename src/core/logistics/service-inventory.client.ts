import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class ServiceInventoryClient {
  private readonly logger = new Logger(ServiceInventoryClient.name);

  constructor(private readonly config: ConfigService) {}

  async notifyShipmentHandover(orderCode: string, organizationId: string): Promise<boolean> {
    const integrationKey = this.config.get<string>('SERVICE_INTEGRATION_API_KEY') ?? '';
    if (!integrationKey) {
      this.logger.warn('Producer inventory callback skipped because SERVICE_INTEGRATION_API_KEY is not configured.');
      return false;
    }
    const baseUrl = (this.config.get<string>('SERVICE_API_URL') ?? 'http://localhost:5030/api').replace(/\/+$/, '');
    try {
      const response = await fetch(
        baseUrl + '/integration/producer-offers/orders/' + encodeURIComponent(orderCode) + '/shipment-handover',
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'content-type': 'application/json',
            'x-service-integration-key': integrationKey,
          },
          body: JSON.stringify({ organizationId }),
          signal: AbortSignal.timeout(8000),
          cache: 'no-store',
        },
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as any;
        this.logger.warn('Producer inventory handover callback failed for ' + orderCode + ': ' + (payload?.message ?? response.status));
        return false;
      }
      return true;
    } catch (error: any) {
      this.logger.warn('Producer inventory handover callback unavailable for ' + orderCode + ': ' + (error?.message ?? 'network error'));
      return false;
    }
  }
}
