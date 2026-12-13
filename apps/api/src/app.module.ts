import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { validateEnvironment } from './config/environment';
import { CoreIdentityModule } from './core-identity/core-identity.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env', validate: validateEnvironment }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('SERVICE_MONGODB_URI'),
        dbName: config.get<string>('SERVICE_MONGODB_DATABASE', 'dehaat_service'),
        autoIndex: true,
        serverSelectionTimeoutMS: 10000,
        maxPoolSize: 15,
        minPoolSize: 0,
        appName: 'dehaat-service-api',
      }),
    }),
    CoreIdentityModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
