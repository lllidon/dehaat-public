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
exports.AcceptBusinessServiceQuoteDto = exports.CreateBusinessServiceRequestDto = exports.BusinessServiceLocationDto = void 0;
const openapi = require("@nestjs/swagger");
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
class BusinessServiceLocationDto {
    label;
    provinceCode;
    cityCode;
    address;
    latitude;
    longitude;
    static _OPENAPI_METADATA_FACTORY() {
        return { label: { required: true, type: () => String, minLength: 2, maxLength: 160 }, provinceCode: { required: false, type: () => String, maxLength: 10 }, cityCode: { required: false, type: () => String, maxLength: 10 }, address: { required: false, type: () => String, maxLength: 500 }, latitude: { required: true, type: () => Number, minimum: -90, maximum: 90 }, longitude: { required: true, type: () => Number, minimum: -180, maximum: 180 } };
    }
}
exports.BusinessServiceLocationDto = BusinessServiceLocationDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 160),
    __metadata("design:type", String)
], BusinessServiceLocationDto.prototype, "label", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(10),
    __metadata("design:type", String)
], BusinessServiceLocationDto.prototype, "provinceCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(10),
    __metadata("design:type", String)
], BusinessServiceLocationDto.prototype, "cityCode", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], BusinessServiceLocationDto.prototype, "address", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-90),
    (0, class_validator_1.Max)(90),
    __metadata("design:type", Number)
], BusinessServiceLocationDto.prototype, "latitude", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-180),
    (0, class_validator_1.Max)(180),
    __metadata("design:type", Number)
], BusinessServiceLocationDto.prototype, "longitude", void 0);
class CreateBusinessServiceRequestDto {
    serviceCode;
    title;
    description;
    idempotencyKey;
    sourceReference;
    location;
    scheduledFrom;
    scheduledTo;
    static _OPENAPI_METADATA_FACTORY() {
        return { serviceCode: { required: true, type: () => String, pattern: "^[a-z][a-z0-9._-]{1,79}$" }, title: { required: true, type: () => String, minLength: 2, maxLength: 160 }, description: { required: false, type: () => String, maxLength: 5000 }, idempotencyKey: { required: true, type: () => String, minLength: 12, maxLength: 100 }, sourceReference: { required: true, type: () => String, minLength: 2, maxLength: 120 }, location: { required: true, type: () => require("./service-request.dto").BusinessServiceLocationDto }, scheduledFrom: { required: false, type: () => String }, scheduledTo: { required: false, type: () => String } };
    }
}
exports.CreateBusinessServiceRequestDto = CreateBusinessServiceRequestDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[a-z][a-z0-9._-]{1,79}$/),
    __metadata("design:type", String)
], CreateBusinessServiceRequestDto.prototype, "serviceCode", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 160),
    __metadata("design:type", String)
], CreateBusinessServiceRequestDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(5000),
    __metadata("design:type", String)
], CreateBusinessServiceRequestDto.prototype, "description", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(12, 100),
    __metadata("design:type", String)
], CreateBusinessServiceRequestDto.prototype, "idempotencyKey", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 120),
    __metadata("design:type", String)
], CreateBusinessServiceRequestDto.prototype, "sourceReference", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: BusinessServiceLocationDto }),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => BusinessServiceLocationDto),
    __metadata("design:type", BusinessServiceLocationDto)
], CreateBusinessServiceRequestDto.prototype, "location", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateBusinessServiceRequestDto.prototype, "scheduledFrom", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateBusinessServiceRequestDto.prototype, "scheduledTo", void 0);
class AcceptBusinessServiceQuoteDto {
    assignmentId;
    static _OPENAPI_METADATA_FACTORY() {
        return { assignmentId: { required: true, type: () => String } };
    }
}
exports.AcceptBusinessServiceQuoteDto = AcceptBusinessServiceQuoteDto;
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Assignment ObjectId containing the selected provider quote.' }),
    (0, class_validator_1.IsMongoId)(),
    __metadata("design:type", String)
], AcceptBusinessServiceQuoteDto.prototype, "assignmentId", void 0);
//# sourceMappingURL=service-request.dto.js.map