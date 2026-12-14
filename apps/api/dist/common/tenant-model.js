"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tenantModel = tenantModel;
function tenantModel(connection, name, schema, collection) {
    const existing = connection.models[name];
    if (existing)
        return existing;
    // Avoid triggering excessive TypeScript type instantiation in Mongoose's
    // generic model() overloads. Keep the public helper type generic instead.
    return connection.model(name, schema, collection);
}
//# sourceMappingURL=tenant-model.js.map