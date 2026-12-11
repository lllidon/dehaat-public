import { ApiProperty,ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray,IsBoolean,IsEmail,IsIn,IsOptional,IsString,Matches,MaxLength,MinLength,ValidateNested } from 'class-validator';import { Type } from 'class-transformer';import { PlatformRole } from '../../../domain/platform-role';
export class AdminUserProfileDto { @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) displayName?:string; @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2048) avatarUrl?:string; @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(12) locale?:string; }
export class CreateAdminUserDto {
 @ApiProperty({example:'admin@dehaat.ir'}) @IsEmail() email!:string;
 @ApiProperty({example:'adminuser'}) @IsString() @Matches(/^[a-z][a-z0-9._-]{2,31}$/) username!:string;
 @ApiProperty({minLength:12,writeOnly:true}) @IsString() @MinLength(12) @MaxLength(128) password!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) firstName?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) lastName?:string;
 @ApiPropertyOptional({enum:PlatformRole,isArray:true}) @IsOptional() @IsArray() @IsIn(Object.values(PlatformRole),{each:true}) roles?:PlatformRole[];
 @ApiPropertyOptional({type:[String],example:['customer.read','catalog.product.update']}) @IsOptional() @IsArray() @IsString({each:true}) access?:string[];
 @ApiPropertyOptional({type:AdminUserProfileDto}) @IsOptional() @ValidateNested() @Type(()=>AdminUserProfileDto) profile?:AdminUserProfileDto;
}
export class UpdateAdminUserDto {
 @ApiPropertyOptional() @IsOptional() @IsEmail() email?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) firstName?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) lastName?:string;
 @ApiPropertyOptional({enum:PlatformRole,isArray:true}) @IsOptional() @IsArray() @IsIn(Object.values(PlatformRole),{each:true}) roles?:PlatformRole[];
 @ApiPropertyOptional({type:[String]}) @IsOptional() @IsArray() @IsString({each:true}) access?:string[];
 @ApiPropertyOptional({type:AdminUserProfileDto}) @IsOptional() @ValidateNested() @Type(()=>AdminUserProfileDto) profile?:AdminUserProfileDto;
 @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?:boolean;
}
export class ChangeAdminPasswordDto { @ApiProperty({minLength:12,writeOnly:true}) @IsString() @MinLength(12) @MaxLength(128) password!:string; }
