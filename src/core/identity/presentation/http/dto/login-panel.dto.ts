import { ApiProperty } from '@nestjs/swagger';
import { Matches, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginPanelDto {
  @ApiProperty({ example: 'admin@dehaat.example' })
  @Matches(/^(?:[a-zA-Z][a-zA-Z0-9._-]{2,31}|[^\s@]+@[^\s@]+\.[^\s@]+)$/)
  @MaxLength(254)
  email: string;

  @ApiProperty({ minLength: 6, maxLength: 128, writeOnly: true })
  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password: string;
}
