import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class MemberLoginDto {
  @ApiProperty({ description: 'ایمیل، شماره همراه یا نام کاربری عضو' })
  @IsString() @Length(3, 254) identifier!: string;
  @ApiProperty({ format: 'password' })
  @IsString() @Length(1, 128) password!: string;
  @ApiProperty() @IsString() @Length(2, 80) clientId!: string;
  @ApiProperty() @IsString() @Length(8, 2048) redirectUri!: string;
  @ApiProperty({ description: 'PKCE S256 challenge' })
  @IsString() @Matches(/^[A-Za-z0-9_-]{43}$/) codeChallenge!: string;
  @ApiProperty() @IsString() @Length(16, 128) state!: string;
  @ApiPropertyOptional({ example: 'openid profile organizations capabilities' })
  @IsOptional() @IsString() @MaxLength(500) scope?: string;
}

export class MemberTokenDto {
  @ApiProperty() @IsString() @Length(32, 128) code!: string;
  @ApiProperty() @IsString() @Length(2, 80) clientId!: string;
  @ApiProperty() @IsString() @Length(8, 2048) redirectUri!: string;
  @ApiProperty() @IsString() @Matches(/^[A-Za-z0-9._~-]{43,128}$/) codeVerifier!: string;
}

export class CreateMemberAccountDto {
  @ApiProperty() @IsString() @Length(2, 160) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() @MaxLength(254) email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\+?[1-9]\d{7,14}$/) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[a-z][a-z0-9._-]{2,31}$/) username?: string;
  @ApiProperty({ format: 'password', minLength: 12 }) @IsString() @Length(12, 128) password!: string;
  @ApiPropertyOptional({ enum: ['active', 'pending'] }) @IsOptional() @IsString() @Matches(/^(active|pending)$/) status?: 'active' | 'pending';
}
export class UpdateMemberAccountDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 160) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() @MaxLength(254) email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\+?[1-9]\d{7,14}$/) phone?: string;
  @ApiPropertyOptional({ enum: ['active', 'pending', 'suspended'] }) @IsOptional() @IsString() @Matches(/^(active|pending|suspended)$/) status?: 'active' | 'pending' | 'suspended';
}
export class CreateCapabilityGrantDto {
  @ApiProperty() @IsString() @Matches(/^[a-f\d]{24}$/i) subjectId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[a-f\d]{24}$/i) organizationId?: string;
  @ApiProperty() @IsString() @Matches(/^[a-z][a-z0-9._-]{2,119}$/) capability!: string;
  @ApiProperty({ enum: ['global', 'organization', 'resource'] }) @IsString() @Matches(/^(global|organization|resource)$/) scopeType!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) scopeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) validUntil?: string;
}
export class IntegrationIntrospectDto {
  @ApiProperty() @IsString() @Length(20, 8192) token!: string;
  @ApiProperty({ enum: ['dehaat-business-api', 'dehaat-service-api'] }) @IsString() @Matches(/^dehaat-(business|service)-api$/) audience!: string;
}
export class CapabilityCheckDto {
  @ApiProperty() @IsString() @Matches(/^[a-f\d]{24}$/i) subjectId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[a-f\d]{24}$/i) organizationId?: string;
  @ApiProperty() @IsString() @Matches(/^[a-z][a-z0-9._-]{2,119}$/) capability!: string;
}
