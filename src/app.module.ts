import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { CoreModule } from './core/core.module';
import { PublicMediaUrlInterceptor } from './platform/http/public-media-url.interceptor';
import { DatabaseModule } from './platform/database/database.module';
import { validateEnvironment } from './platform/configuration/environment.validation';
import { LandingController } from './platform/http/landing.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: '.env',
      validate: validateEnvironment,
    }),
    DatabaseModule,
    CoreModule,
  ],
  controllers: [LandingController],
  providers: [{ provide: APP_INTERCEPTOR, useClass: PublicMediaUrlInterceptor }],
})
export class AppModule {}
