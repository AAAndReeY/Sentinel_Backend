import { IsBoolean, IsOptional, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';

export class ValidateReportDto {
  @IsBoolean()
  approved: boolean;

  @IsOptional()
  @IsBoolean()
  correction?: boolean;

  @ValidateIf(dto => dto.approved === false)
  @IsString()
  @Matches(/\S/, { message: 'Escribe una observación' })
  @MaxLength(2000)
  rejection_reason?: string;
}
