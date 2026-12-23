"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryMovementSchema = exports.InventoryBalanceSchema = exports.WarehouseSchema = void 0;
const mongoose_1 = require("mongoose");
const WarehouseLocationSchema = new mongoose_1.Schema({
    type: { type: String, enum: ['Point'], required: true, default: 'Point' },
    coordinates: {
        type: [Number],
        required: true,
        validate: {
            validator: (value) => Array.isArray(value) && value.length === 2 &&
                Number.isFinite(value[0]) && value[0] >= -180 && value[0] <= 180 &&
                Number.isFinite(value[1]) && value[1] >= -90 && value[1] <= 90,
            message: 'مختصات جغرافیایی انبار معتبر نیست.',
        },
    },
}, { _id: false, strict: 'throw' });
exports.WarehouseSchema = new mongoose_1.Schema({
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 24, match: /^[A-Z0-9][A-Z0-9_-]*$/ },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    address: { type: String, trim: true, maxlength: 1000 },
    province: { type: String, trim: true, maxlength: 100 },
    provinceCode: { type: String, trim: true, maxlength: 10, match: /^\d{1,10}$/ },
    city: { type: String, trim: true, maxlength: 100 },
    cityCode: { type: String, trim: true, maxlength: 10, match: /^\d{1,10}$/ },
    location: { type: WarehouseLocationSchema, default: undefined },
    description: { type: String, trim: true, maxlength: 1000 },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    archivedAt: { type: Date, default: null },
}, { collection: 'warehouses', timestamps: true, strict: 'throw', optimisticConcurrency: true });
exports.WarehouseSchema.index({ code: 1 }, { unique: true });
exports.WarehouseSchema.index({ location: '2dsphere' });
exports.InventoryBalanceSchema = new mongoose_1.Schema({
    productId: { type: mongoose_1.Schema.Types.ObjectId, required: true },
    warehouseId: { type: mongoose_1.Schema.Types.ObjectId, required: true },
    qualityCode: { type: String, trim: true, uppercase: true, maxlength: 1, match: /^[A-Z0-9]$/, default: '0' },
    qualityLabel: { type: String, trim: true, maxlength: 40, default: 'طبقه‌بندی‌نشده' },
    quantityBase: { type: Number, required: true, default: 0 },
    reservedQuantityBase: { type: Number, required: true, default: 0, min: 0 },
    reservationKeys: { type: [String], default: [] },
    averageCostMinor: { type: Number, required: true, default: 0 },
    version: { type: Number, required: true, default: 0 },
    lockToken: { type: String },
    lockExpiresAt: { type: Date },
}, { collection: 'inventory_balances', timestamps: true, strict: 'throw' });
exports.InventoryBalanceSchema.index({ productId: 1, warehouseId: 1, qualityCode: 1 }, { unique: true, name: 'uniq_inventory_product_warehouse_quality' });
exports.InventoryBalanceSchema.index({ warehouseId: 1, quantityBase: 1 });
exports.InventoryMovementSchema = new mongoose_1.Schema({
    financialPostingRequired: { type: Boolean, default: false },
    productId: { type: mongoose_1.Schema.Types.ObjectId, required: true, index: true },
    warehouseId: { type: mongoose_1.Schema.Types.ObjectId, required: true, index: true },
    qualityCode: { type: String, trim: true, uppercase: true, maxlength: 1, match: /^[A-Z0-9]$/, default: '0' },
    qualityLabel: { type: String, trim: true, maxlength: 40, default: 'طبقه‌بندی‌نشده' },
    type: { type: String, enum: ['opening', 'receipt', 'adjustment', 'sale', 'return', 'transfer_in', 'transfer_out', 'reversal', 'reserve', 'release'], required: true },
    quantityDeltaBase: { type: Number, required: true },
    reservedDeltaBase: { type: Number, required: true, default: 0 },
    reservationKey: { type: String, trim: true, maxlength: 180 },
    unitCostMinor: { type: Number, min: 0, default: 0 },
    idempotencyKey: { type: String, required: true, maxlength: 180 },
    beforeVersion: { type: Number, required: true },
    afterVersion: { type: Number, required: true },
    status: { type: String, enum: ['pending', 'applied'], default: 'pending', required: true },
    referenceType: { type: String, maxlength: 40 },
    referenceId: { type: String, maxlength: 80 },
    actorId: { type: String, required: true },
    reason: { type: String, trim: true, maxlength: 500 },
}, { collection: 'inventory_movements', timestamps: true, strict: 'throw' });
exports.InventoryMovementSchema.index({ idempotencyKey: 1 }, { unique: true });
exports.InventoryMovementSchema.index({ productId: 1, warehouseId: 1, qualityCode: 1, createdAt: -1 });
//# sourceMappingURL=inventory.schemas.js.map