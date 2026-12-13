import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { businessSwaggerDocumentOptions, businessSwaggerUiOptions, createBusinessSwaggerConfig } from './config/swagger';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  app.enableShutdownHooks();
  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  const config = app.get(ConfigService);
  const origins = (config.get<string>('CORS_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: origins.length > 0 ? origins : false,
    credentials: true,
  });

  if (config.get<string>('SWAGGER_ENABLED', 'true') === 'true') {
    const document = SwaggerModule.createDocument(
      app,
      createBusinessSwaggerConfig(),
      businessSwaggerDocumentOptions,
    );

    SwaggerModule.setup('docs', app, document, {
      jsonDocumentUrl: 'docs/openapi.json',
      swaggerOptions: businessSwaggerUiOptions,
    });
  }

  const port = config.getOrThrow<number>('PORT');
  await app.listen(port, config.get<string>('HOST', '0.0.0.0'));
  console.log(`Dehaat Business API is running on port ${port}.`);
}

void bootstrap();
