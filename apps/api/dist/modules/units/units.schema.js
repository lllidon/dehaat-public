"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BusinessUnitSchema = void 0;
const mongoose_1 = require("mongoose");
exports.BusinessUnitSchema = new mongoose_1.Schema({
    code: { type: String, required: true, trim: true, lowercase: true, maxlength: 30, match: /^[a-z0-9][a-z0-9_-]{0,29}$/ },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    symbol: { type: String, trim: true, maxlength: 12 },
    dimension: { type: String, required: true, enum: ['count', 'mass', 'volume', 'length', 'area', 'time', 'package', 'other'] },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
}, { collection: 'units', timestamps: true, strict: 'throw', optimisticConcurrency: true });
exports.BusinessUnitSchema.index({ code: 1 }, { unique: true });
//# sourceMappingURL=units.schema.js.map