import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const origins = config.get<string>('CORS_ORIGINS', '').split(',').map(value => value.trim()).filter(Boolean);

  app.use(helmet());
  app.enableCors({ origin: origins.length ? origins : false, credentials: true });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }));

  if (config.get<boolean>('SWAGGER_ENABLED', config.get<string>('NODE_ENV') !== 'production')) {
    const swagger = new DocumentBuilder()
      .setTitle('Dehaat Service Provider API')
      .setDescription([
        'مستندات API زیرسیستم ارائه‌دهندگان خدمات دهات.',
        '',
        'Member endpoints use a Core-issued Bearer access token with audience dehaat-service-api.',
        'Server-to-server integration endpoints use the x-service-integration-key header and must only be called by trusted backend services.',
        '',
        'تمام مسیرهای عملیاتی زیر پیشوند /api قرار دارند. مسیرهای Integration برای استفاده پنل یا مرورگر عمومی نیستند.',
      ].join('\n'))
      .setVersion('1.0.0')
      .addBearerAuth({
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Core-issued access token for the dehaat-service-api audience.',
      }, 'bearer')
      .addApiKey({
        type: 'apiKey',
        in: 'header',
        name: 'x-service-integration-key',
        description: 'Server-to-server credential. Never expose this key in a browser or frontend application.',
      }, 'service-integration')
      .build();

    const document = SwaggerModule.createDocument(app, swagger);
    SwaggerModule.setup('docs', app, document, {
      useGlobalPrefix: true,
      jsonDocumentUrl: 'docs-json',
      customSiteTitle: 'Dehaat Service Provider API',
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
        docExpansion: 'list',
        filter: true,
        tagsSorter: 'alpha',
        operationsSorter: 'alpha',
      },
    });
  }

  app.enableShutdownHooks();
  await app.listen(config.get<number>('PORT', 5030), config.get<string>('HOST', '0.0.0.0'));
}

void bootstrap();
