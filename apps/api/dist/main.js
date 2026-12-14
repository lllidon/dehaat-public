"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const core_1 = require("@nestjs/core");
const swagger_1 = require("@nestjs/swagger");
const swagger_2 = require("./config/swagger");
const app_module_1 = require("./app.module");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule, { logger: ['error'] });
    app.enableShutdownHooks();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new common_1.ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
    }));
    const config = app.get(config_1.ConfigService);
    const origins = (config.get('CORS_ORIGINS') ?? '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
    app.enableCors({
        origin: origins.length > 0 ? origins : false,
        credentials: true,
    });
    if (config.get('SWAGGER_ENABLED', 'true') === 'true') {
        const document = swagger_1.SwaggerModule.createDocument(app, (0, swagger_2.createBusinessSwaggerConfig)(), swagger_2.businessSwaggerDocumentOptions);
        swagger_1.SwaggerModule.setup('docs', app, document, {
            jsonDocumentUrl: 'docs/openapi.json',
            swaggerOptions: swagger_2.businessSwaggerUiOptions,
        });
    }
    const port = config.getOrThrow('PORT');
    await app.listen(port, config.get('HOST', '0.0.0.0'));
    console.log(`Dehaat Business API is running on port ${port}.`);
}
void bootstrap();
//# sourceMappingURL=main.js.map