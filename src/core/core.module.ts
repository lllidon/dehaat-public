import { Module } from '@nestjs/common';
import { NotificationModule } from './notifications/notification.module';
import { CustomerModule } from './customer/customer.module';
import { HealthModule } from './health/health.module';
import { IdentityModule } from './identity/identity.module';
import { OrganizationModule } from './organization/organization.module';
import { CatalogModule } from './catalog/catalog.module';
import { GeographyModule } from './geography/geography.module';
import { AuditModule } from './audit/audit.module';
import { VisitorTrackingModule } from './visitor-tracking/visitor-tracking.module';
import { DirectoryModule } from './directory/directory.module';
import { LogisticsModule } from './logistics/logistics.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { WalletModule } from './wallet/wallet.module';
import { OrdersModule } from './orders/orders.module';
import { BranchNetworkModule } from './branch-network/branch-network.module';
import { ProducerModule } from './producer/producer.module';
import { ServiceProviderReviewModule } from './service-integration/service-provider-review.module';
import { ProductReviewModule } from './product-review/product-review.module';
import { MediaModule } from './media/media.module';
import { SiteContentModule } from './site-content/site-content.module';

@Module({ imports: [HealthModule, IdentityModule, CustomerModule, OrganizationModule, ProducerModule, CatalogModule, GeographyModule, AuditModule, VisitorTrackingModule, DirectoryModule, LogisticsModule, AnalyticsModule, WalletModule, OrdersModule, BranchNetworkModule, ServiceProviderReviewModule, ProductReviewModule, MediaModule, SiteContentModule, NotificationModule] })
export class CoreModule {}
