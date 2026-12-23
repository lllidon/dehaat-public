"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UnitDto = void 0;
const openapi = require("@nestjs/swagger");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const dimensions = ['count', 'mass', 'volume', 'length', 'area', 'time', 'package', 'other'];
class UnitDto {
    code;
    name;
    dimension;
    symbol;
    static _OPENAPI_METADATA_FACTORY() {
        return { code: { required: true, type: () => String, minLength: 1, maxLength: 30, pattern: "^[a-zA-Z0-9][a-zA-Z0-9_-]{0,29}$" }, name: { required: true, type: () => String, minLength: 1, maxLength: 60 }, dimension: { required: true, enum: ["length", "count", "mass", "volume", "package", "area", "time", "other"], enum: dimensions }, symbol: { required: false, type: () => String, minLength: 1, maxLength: 12 } };
    }
}
exports.UnitDto = UnitDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'crate' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 30),
    (0, class_validator_1.Matches)(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,29}$/),
    __metadata("design:type", String)
], UnitDto.prototype, "code", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'سبد' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 60),
    __metadata("design:type", String)
], UnitDto.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ enum: dimensions }),
    (0, class_validator_1.IsIn)(dimensions),
    __metadata("design:type", Object)
], UnitDto.prototype, "dimension", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 12),
    __metadata("design:type", String)
], UnitDto.prototype, "symbol", void 0);
//# sourceMappingURL=units.dto.js.map