import { Module } from '@nestjs/common';
import { CustomerModule } from './customer/customer.module';
import { HealthModule } from './health/health.module';
import { IdentityModule } from './identity/identity.module';

@Module({
  imports: [HealthModule, IdentityModule, CustomerModule],
})
export class CoreModule {}
