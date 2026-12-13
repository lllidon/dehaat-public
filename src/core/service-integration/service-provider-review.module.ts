import { Module } from '@nestjs/common';
import { ServiceProviderReviewController } from './service-provider-review.controller';
import { ServiceProviderReviewService } from './service-provider-review.service';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';

@Module({
  controllers: [ServiceProviderReviewController],
  providers: [ServiceProviderReviewService, PanelAccessGuard],
})
export class ServiceProviderReviewModule {}
