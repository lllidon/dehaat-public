import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import express from 'express';
import { resolve } from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './platform/http/api-exception.filter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn', 'fatal'] });
  const config = app.get(ConfigService);
  const corsOrigins = (config.get<string>('CORS_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const standardSecurityHeaders = helmet();
  // Swagger UI ships an inline bootstrap script; relax script-src only on its own routes.
  const swaggerSecurityHeaders = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        fontSrc: ["'self'", 'https:', 'data:'],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        scriptSrcAttr: ["'none'"],
        styleSrc: ["'self'", 'https:', "'unsafe-inline'"],
      },
    },
  });
  app.use((request: Request, response: Response, next: NextFunction) => {
    const securityHeaders = request.path.startsWith('/api/docs')
      ? swaggerSecurityHeaders
      : standardSecurityHeaders;
    securityHeaders(request, response, next);
  });
  // Public catalog media is intentionally embeddable by the storefront and admin panel,
  // which commonly run on different origins/ports from Core. Keep private customer media unserved.
  app.use((request: Request, response: Response, next: NextFunction) => {
    if (/^\/upload\/(product|business|category|brand|homepage)\//.test(request.path)) {
      response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    }
    next();
  });
  app.enableCors({
    origin: corsOrigins.length > 0 ? corsOrigins : false,
    credentials: true,
  });
  const uploadRoot = resolve(process.cwd(), config.get<string>('UPLOAD_ROOT', './upload'));
  for (const category of ['product', 'business', 'category', 'brand', 'homepage']) {
    app.use('/upload/' + category, express.static(resolve(uploadRoot, category), {
      index: false, immutable: true, maxAge: '30d', fallthrough: false,
    }));
  }
  app.setGlobalPrefix('api', {
    exclude: [{ path: '/', method: RequestMethod.GET }],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Dehaat Core API')
    .setDescription('Platform core API. Routes are grouped by consumer channel and authority.')
    .setVersion('1.0.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'panel-access-token',
    )
    .addTag('System / Health')
    .addTag('Panel / Authentication')
    .addTag('Panel / Customers')
    .addTag('Panel / Customer Addresses')
    .addTag('Panel / Users')
    .addTag('Panel / IAM')
    .addTag('Panel / Catalog')
    .addTag('Panel / Organization Review')
    .addTag('Panel / Logistics')
    .addTag('Integration / Logistics')
    .addTag('Panel / Sales Analytics')
    .addTag('Integration / Sales Analytics')
    .addTag('Integration / Account Upgrade')
    .addTag('Panel / Marketplace Orders')
    .addTag('Integration / Marketplace Orders')
    .addTag('Panel / Wallet & Finance')
    .addTag('Integration / Wallet & Finance')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
    },
  });

  const port = config.get<number>('PORT', 6030);
  await app.listen(port, '0.0.0.0');
  console.log(`Dehaat Core is running at http://localhost:${port} | Swagger: http://localhost:${port}/api/docs`);
}

void bootstrap();
