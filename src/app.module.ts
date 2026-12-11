import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CoreModule } from './core/core.module';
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
})
export class AppModule {}
