import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { resolve } from 'node:path';
import { validateEnvironment } from './config/environment';
import { CoreIdentityModule } from './core-identity/core-identity.module';
import { HealthController } from './health/health.controller';
import { ProvidersModule } from './providers/providers.module';
import { JobsModule } from './jobs/jobs.module';
import { ProducerCatalogModule } from './producer-catalog/producer-catalog.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // From apps/api/dist (production) or apps/api/src (development) to repo root.
      envFilePath: resolve(__dirname, '../../../.env'),
      validate: validateEnvironment,
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('SERVICE_MONGODB_URI'),
        dbName: config.get<string>('SERVICE_MONGODB_DATABASE', 'dehaat_service'),
        autoIndex: true, serverSelectionTimeoutMS: 10000, maxPoolSize: 15, minPoolSize: 0,
        appName: 'dehaat-service-api',
      }),
    }),
    CoreIdentityModule, ProvidersModule, JobsModule, ProducerCatalogModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
