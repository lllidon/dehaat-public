import { ApiProperty,ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn,IsOptional,IsString,MaxLength } from 'class-validator';
export class ReviewOrganizationDto {
 @ApiProperty({enum:['approved','rejected','changes_requested']}) @IsIn(['approved','rejected','changes_requested']) decision!: 'approved'|'rejected'|'changes_requested';
 @ApiPropertyOptional({maxLength:1500}) @IsOptional() @IsString() @MaxLength(1500) reason?:string;
}
