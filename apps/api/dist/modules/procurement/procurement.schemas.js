"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PurchaseInvoiceSchema = void 0;
const mongoose_1 = require("mongoose");
const PurchaseInvoiceItemSchema = new mongoose_1.Schema({
    productId: { type: mongoose_1.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true, maxlength: 180 },
    sku: { type: String, required: true, trim: true, maxlength: 80 },
    qualityCode: { type: String, trim: true, uppercase: true, maxlength: 1, match: /^[A-Z0-9]$/, default: '0' },
    qualityLabel: { type: String, trim: true, maxlength: 40, default: 'طبقه‌بندی‌نشده' },
    imageUrl: { type: String, maxlength: 2000 },
    quantity: { type: Number, required: true, min: 0.000001 },
    unitCode: { type: String, required: true, maxlength: 30 },
    baseUnitCode: { type: String, required: true, maxlength: 30 },
    baseQuantity: { type: Number, required: true, min: 0.000001 },
    conversionNumerator: { type: Number, required: true, min: 1 },
    conversionDenominator: { type: Number, required: true, min: 1 },
    unitCostMinor: { type: Number, min: 1 },
    lineTotalMinor: { type: Number, min: 0 },
}, { _id: true, strict: 'throw' });
exports.PurchaseInvoiceSchema = new mongoose_1.Schema({
    number: { type: String, required: true, unique: true, maxlength: 40 },
    idempotencyKey: { type: String, required: true, unique: true, maxlength: 180 },
    supplierName: { type: String, required: true, trim: true, maxlength: 160 },
    supplierInvoiceNumber: { type: String, trim: true, maxlength: 80 },
    warehouseId: { type: mongoose_1.Schema.Types.ObjectId, required: true },
    status: { type: String, enum: ['draft', 'receiving', 'received'], required: true, default: 'draft' },
    items: { type: [PurchaseInvoiceItemSchema], required: true, default: [] },
    pricedSubtotalMinor: { type: Number, required: true, min: 0, default: 0 },
    pricedItemCount: { type: Number, required: true, min: 0, default: 0 },
    unpricedItemCount: { type: Number, required: true, min: 0, default: 0 },
    currencyCode: { type: String, required: true, uppercase: true, maxlength: 3 },
    notes: { type: String, maxlength: 2000 },
    createdBy: { type: String, required: true },
    receivedBy: { type: String },
    receivedAt: { type: Date },
    returnedQuantities: { type: mongoose_1.Schema.Types.Mixed },
    returnAppliedIds: { type: [String], default: undefined },
    returnLock: { type: String },
}, { collection: 'purchase_invoices', timestamps: true, strict: 'throw', optimisticConcurrency: true });
exports.PurchaseInvoiceSchema.index({ status: 1, createdAt: -1 });
exports.PurchaseInvoiceSchema.index({ supplierName: 1, createdAt: -1 });
//# sourceMappingURL=procurement.schemas.js.map