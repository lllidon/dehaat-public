import {ApiProperty,ApiPropertyOptional} from '@nestjs/swagger';import {IsBoolean,IsIn,IsLatitude,IsLongitude,IsOptional,IsString,MaxLength,ValidateNested,IsArray,ArrayMaxSize} from 'class-validator';import {Type} from 'class-transformer';
export class AddressLocationDto{@ApiProperty({enum:['Point'],default:'Point'})@IsIn(['Point'])type:'Point'='Point';@ApiProperty({example:[51.389,35.689],description:'[longitude, latitude]'})@IsArray()@ArrayMaxSize(2) coordinates:number[];}
export class CreateAddressDto{
 @ApiProperty({example:'خانه'})@IsString()@MaxLength(80)title!:string;
 @ApiProperty({enum:['home','work','farm','garden','warehouse','shop','factory','other']})@IsIn(['home','work','farm','garden','warehouse','shop','factory','other'])type!:string;
 @ApiProperty()@IsString()@MaxLength(1000)fullAddress!:string;
 @ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(80)province?:string;@ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(80)county?:string;@ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(80)city?:string;@ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(80)village?:string;@ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(120)district?:string;@ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(160)street?:string;@ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(160)alley?:string;@ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(30)plaque?:string;@ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(30)unit?:string;@ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(20)postalCode?:string;
 @ApiPropertyOptional({type:AddressLocationDto})@IsOptional()@ValidateNested()@Type(()=>AddressLocationDto)location?:AddressLocationDto;
 @ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(100)recipientName?:string;@ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(20)recipientMobile?:string;@ApiPropertyOptional()@IsOptional()@IsString()@MaxLength(500)deliveryInstructions?:string;@ApiPropertyOptional()@IsOptional()@IsBoolean()isDefault?:boolean;
}
export class UpdateAddressDto extends CreateAddressDto {}
