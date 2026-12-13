import { Module } from '@nestjs/common';
import { ServiceProviderReviewController } from './service-provider-review.controller';
import { ServiceProviderReviewService } from './service-provider-review.service';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { IdentityModule } from '../identity/identity.module';

@Module({
  imports: [IdentityModule],
  controllers: [ServiceProviderReviewController],
  providers: [ServiceProviderReviewService, PanelAccessGuard],
})
export class ServiceProviderReviewModule {}
