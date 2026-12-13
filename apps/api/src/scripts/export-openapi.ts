import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from '../app.module';
import {
  businessSwaggerDocumentOptions,
  createBusinessSwaggerConfig,
} from '../config/swagger';

async function exportOpenApi(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });

  try {
    app.setGlobalPrefix('api');
    const document = SwaggerModule.createDocument(
      app,
      createBusinessSwaggerConfig(),
      businessSwaggerDocumentOptions,
    );

    const outputPath = resolve(process.cwd(), '../../docs/api/openapi.json');
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, JSON.stringify(document, null, 2) + '\n', 'utf8');
    process.stdout.write('OpenAPI specification exported to docs/api/openapi.json\n');
  } finally {
    await app.close();
  }
}

void exportOpenApi();
