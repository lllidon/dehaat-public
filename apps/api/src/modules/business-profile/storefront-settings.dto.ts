import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsString, MaxLength, ValidateNested, Matches } from 'class-validator';

export class StoreBannerDto {
  @IsString() @MaxLength(120) title!: string;
  @IsString() @Matches(/^(https:\/\/[^\s]+|\/[^/\s][^\s]*)$/) @MaxLength(2048) imageUrl!: string;
}
export class StorefrontSettingsDto {
  @IsString() @MaxLength(120) name!: string;
  @IsString() @MaxLength(90000) @Matches(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$|^(https:\/\/[^\s]+|\/[^/\s][^\s]*)$|^$/) logoUrl!: string;
  @IsString() @MaxLength(500) address!: string;
  @IsString() @MaxLength(40) phone!: string;
  @IsString() @MaxLength(1000) description!: string;
  @IsIn(['sabz','darya','khak','nil','anari']) theme!: string;
  @IsArray() @ArrayMaxSize(10) @ValidateNested({each:true}) @Type(()=>StoreBannerDto) sliders!: StoreBannerDto[];
  @IsArray() @ArrayMaxSize(10) @ValidateNested({each:true}) @Type(()=>StoreBannerDto) banners!: StoreBannerDto[];
}
