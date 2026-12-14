"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const core_1 = require("@nestjs/core");
const swagger_1 = require("@nestjs/swagger");
const app_module_1 = require("../app.module");
const swagger_2 = require("../config/swagger");
async function exportOpenApi() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule, { logger: false });
    try {
        app.setGlobalPrefix('api');
        const document = swagger_1.SwaggerModule.createDocument(app, (0, swagger_2.createBusinessSwaggerConfig)(), swagger_2.businessSwaggerDocumentOptions);
        const outputPath = (0, node_path_1.resolve)(process.cwd(), '../../docs/api/openapi.json');
        (0, node_fs_1.mkdirSync)((0, node_path_1.dirname)(outputPath), { recursive: true });
        (0, node_fs_1.writeFileSync)(outputPath, JSON.stringify(document, null, 2) + '\n', 'utf8');
        process.stdout.write('OpenAPI specification exported to docs/api/openapi.json\n');
    }
    finally {
        await app.close();
    }
}
void exportOpenApi();
//# sourceMappingURL=export-openapi.js.map