import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';

export class CreateProductReviewDto {
  @ApiProperty({ example: 'D0612000001', description: 'A delivered order owned by the authenticated customer.' })
  @IsString()
  @Matches(/^D\\d{10}$/)
  orderCode!: string;

  @ApiProperty({ minimum: 1, maximum: 500 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  lineNo!: number;

  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiProperty({ example: 'کیفیت عالی و بسته‌بندی مناسب' })
  @IsString()
  @Length(3, 120)
  title!: string;

  @ApiProperty({ example: 'محصول مطابق توضیحات بود و کیفیت آن رضایت‌بخش بود.' })
  @IsString()
  @Length(20, 3000)
  body!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  pros?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  cons?: string[];

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  recommended?: boolean;

  @ApiPropertyOptional({ default: false, description: 'Do not publish or snapshot the customer name.' })
  @IsOptional()
  @IsBoolean()
  anonymous?: boolean;
}

export class EditProductReviewDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(3, 120)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(20, 3000)
  body?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  pros?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  cons?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  recommended?: boolean | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  anonymous?: boolean;

  @ApiProperty({ description: 'Reason for the administrative edit; retained in the audit history.' })
  @IsString()
  @Length(3, 1000)
  note!: string;
}

export class ModerateProductReviewDto {
  @ApiProperty({ enum: ['approved', 'rejected', 'hidden', 'pending_review'] })
  @IsIn(['approved', 'rejected', 'hidden', 'pending_review'])
  status!: 'approved' | 'rejected' | 'hidden' | 'pending_review';

  @ApiPropertyOptional({ maxLength: 1200 })
  @IsOptional()
  @IsString()
  @MaxLength(1200)
  note?: string;
}
