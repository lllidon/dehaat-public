import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsMongoId, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { WalletOwnerType, WalletStatus } from '../../../domain/wallet.enums';
const keyPattern=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;
export class CreateWalletCurrencyDto {
 @ApiProperty({example:'KARSA'}) @IsString() @Matches(/^[A-Z][A-Z0-9]{1,11}$/) code!:string;
 @ApiProperty({example:'کارسا'}) @IsString() @MaxLength(100) name!:string;
 @ApiProperty({example:'کارسا'}) @IsString() @MaxLength(20) symbol!:string;
 @ApiProperty({example:0,minimum:0,maximum:6}) @IsInt() @Min(0) @Max(6) decimals!:number;
 @ApiPropertyOptional({default:false}) @IsOptional() @IsBoolean() isBase?:boolean;
 @ApiPropertyOptional({default:true}) @IsOptional() @IsBoolean() isActive?:boolean;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) description?:string;
}
export class UpdateWalletCurrencyDto extends PartialType(CreateWalletCurrencyDto) {}
export class CreateWalletDto {
 @ApiProperty({enum:WalletOwnerType}) @IsEnum(WalletOwnerType) ownerType!:WalletOwnerType;
 @ApiProperty({example:'65a123456789012345678901'}) @IsMongoId() ownerId!:string;
 @ApiProperty({example:'KARSA'}) @IsString() @Matches(/^[A-Z][A-Z0-9]{1,11}$/) currencyCode!:string;
}
export class AmountDto {
 @ApiProperty({example:10000,description:'Integer amount in the currency minor unit; never send floating-point amounts.'}) @IsInt() @Min(1) amountMinor!:number;
 @ApiProperty({example:'order:123:reserve'}) @IsString() @Matches(keyPattern) idempotencyKey!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) description?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) referenceType?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) referenceId?:string;
}
export class DepositDto extends AmountDto {}
export class TransferDto {
 @ApiProperty() @IsMongoId() fromWalletId!:string;
 @ApiProperty() @IsMongoId() toWalletId!:string;
 @ApiProperty({example:10000}) @IsInt() @Min(1) amountMinor!:number;
 @ApiProperty() @IsString() @Matches(keyPattern) idempotencyKey!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) description?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) referenceType?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) referenceId?:string;
}
export class WalletAdjustmentDto {
 @ApiProperty({example:5000,description:'Positive credits the wallet; negative debits it. Integer minor units.'}) @IsInt() amountMinor!:number;
 @ApiProperty({example:'اصلاح مانده بر اساس سند شماره ...'}) @IsString() @MaxLength(1000) reason!:string;
 @ApiProperty() @IsString() @Matches(keyPattern) idempotencyKey!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) referenceType?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) referenceId?:string;
}
export class CreditLimitDto {
 @ApiProperty({example:50000,minimum:0}) @IsInt() @Min(0) creditLimitMinor!:number;
 @ApiProperty() @IsString() @MaxLength(1000) reason!:string;
}
export class WalletStatusDto {
 @ApiProperty({enum:[WalletStatus.ACTIVE,WalletStatus.FROZEN,WalletStatus.CLOSED]}) @IsIn([WalletStatus.ACTIVE,WalletStatus.FROZEN,WalletStatus.CLOSED]) status!:WalletStatus;
 @ApiProperty() @IsString() @MaxLength(1000) reason!:string;
}
export class WithdrawalRequestDto extends AmountDto {
 @ApiPropertyOptional({description:'Masked or tokenized destination reference; never send full card credentials.'}) @IsOptional() @IsString() @MaxLength(300) destination?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) customerNote?:string;
}
export class ReviewWithdrawalDto {
 @ApiProperty({enum:['paid','rejected']}) @IsIn(['paid','rejected']) decision!: 'paid'|'rejected';
 @ApiProperty() @IsString() @MaxLength(1000) reviewNote!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) payoutReference?:string;
}
export class CreateExchangeRateDto {
 @ApiProperty({example:'IRR'}) @IsString() @Matches(/^[A-Z][A-Z0-9]{1,11}$/) sourceCurrencyCode!:string;
 @ApiProperty({example:'TOMAN'}) @IsString() @Matches(/^[A-Z][A-Z0-9]{1,11}$/) targetCurrencyCode!:string;
 @ApiProperty({example:1,description:'Exact rational rate: target minor units = floor(source minor units × numerator / denominator).'}) @IsInt() @Min(1) numerator!:number;
 @ApiProperty({example:10}) @IsInt() @Min(1) denominator!:number;
 @ApiProperty({example:'2026-12-12T00:00:00.000Z'}) @IsDateString() validFrom!:string;
 @ApiPropertyOptional() @IsOptional() @IsDateString() validUntil?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?:string;
}
export class FxTransferDto extends TransferDto {}
export class WalletListQueryDto {
 @ApiPropertyOptional({enum:WalletOwnerType}) @IsOptional() @IsEnum(WalletOwnerType) ownerType?:WalletOwnerType;
 @ApiPropertyOptional() @IsOptional() @IsMongoId() ownerId?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() currencyCode?:string;
 @ApiPropertyOptional({enum:WalletStatus}) @IsOptional() @IsEnum(WalletStatus) status?:WalletStatus;
 @ApiPropertyOptional({default:100}) @IsOptional() @IsInt() @Min(1) @Max(500) limit?:number;
}
export class DocumentListQueryDto {
 @ApiPropertyOptional() @IsOptional() @IsString() documentType?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() referenceType?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() referenceId?:string;
 @ApiPropertyOptional() @IsOptional() @IsDateString() from?:string;
 @ApiPropertyOptional() @IsOptional() @IsDateString() to?:string;
 @ApiPropertyOptional({default:100}) @IsOptional() @IsInt() @Min(1) @Max(300) limit?:number;
}

export class CreateWalletCardTransferDto {
 @ApiProperty({example:2500000,description:'Amount in integer IRR.'}) @IsInt() @Min(1000) amountMinor!:number;
 @ApiProperty({example:'card-transfer:550e8400-e29b-41d4-a716-446655440000'}) @IsString() @Matches(keyPattern) requestKey!:string;
 @ApiPropertyOptional({example:'mellat',description:'Selected source bank code from the public wallet bank list.'}) @IsOptional() @IsString() @MaxLength(40) bankCode?:string;
 @ApiPropertyOptional({example:'بانک ملت',description:'Legacy source bank name accepted for backward compatibility.'}) @IsOptional() @IsString() @MaxLength(100) bankName?:string;
 @ApiProperty({example:'1234'}) @IsString() @Matches(/^\d{4}$/) senderCardLast4!:string;
 @ApiProperty({example:'123456789012'}) @IsString() @MaxLength(120) referenceNumber!:string;
 @ApiProperty({example:'2026-12-16T10:30:00.000Z'}) @IsDateString() transferredAt!:string;
 @ApiPropertyOptional({description:'Receipt or transfer tracking reference; do not send card credentials.'}) @IsOptional() @IsString() @MaxLength(500) receiptReference?:string;
}

export class CreateWalletGatewayPaymentDto {
 @ApiProperty({example:2500000,description:'Amount in integer IRR.'}) @IsInt() @Min(1000) amountMinor!:number;
 @ApiProperty({example:'gateway:550e8400-e29b-41d4-a716-446655440000'}) @IsString() @Matches(keyPattern) requestKey!:string;
 @ApiPropertyOptional({description:'Checkout group that this gateway top-up is intended to settle.'}) @IsOptional() @IsString() @Matches(/^[A-Za-z0-9_-]{12,120}$/) checkoutGroupId?:string;
}

export class UpdateWalletPaymentSettingsDto {
 @ApiProperty({description:'Enable card-to-card wallet funding.'}) @IsBoolean() cardTransferEnabled!:boolean;
 @ApiPropertyOptional({example:'mellat'}) @IsOptional() @IsString() @MaxLength(40) cardTransferBankCode?:string;
 @ApiPropertyOptional({example:'1234567890123456'}) @IsOptional() @IsString() @MaxLength(32) cardNumber?:string;
 @ApiPropertyOptional({example:'شرکت دهات'}) @IsOptional() @IsString() @MaxLength(160) accountHolder?:string;
 @ApiPropertyOptional({example:'IR123456789012345678901234'}) @IsOptional() @IsString() @MaxLength(32) iban?:string;
 @ApiProperty({description:'Enable online gateway wallet funding when server credentials are configured.'}) @IsBoolean() gatewayEnabled!:boolean;
}

export class ReviewWalletCardTransferDto {
 @ApiProperty({enum:['approved','rejected']}) @IsIn(['approved','rejected']) decision!: 'approved'|'rejected';
 @ApiProperty({example:'تطبیق شماره پیگیری با گردش حساب انجام شد.'}) @IsString() @MaxLength(1000) reviewNote!:string;
}
