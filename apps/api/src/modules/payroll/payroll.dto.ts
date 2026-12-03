import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SalaryCalculationType, SalaryComponentType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumberString,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateSalaryComponentDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: SalaryComponentType })
  @IsEnum(SalaryComponentType)
  type: SalaryComponentType;

  @ApiProperty({ enum: SalaryCalculationType })
  @IsEnum(SalaryCalculationType)
  calculationType: SalaryCalculationType;

  @ApiProperty()
  @IsNumberString()
  defaultValue: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isTaxable = true;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isStatutory = false;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  priority = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;
}

export class StructureItemInputDto {
  @ApiProperty()
  @IsUUID('4')
  componentId: string;

  @ApiProperty({ enum: SalaryCalculationType })
  @IsEnum(SalaryCalculationType)
  calculationType: SalaryCalculationType;

  @ApiProperty()
  @IsNumberString()
  value: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder = 1;
}

export class CreateSalaryStructureDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ type: [StructureItemInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StructureItemInputDto)
  items: StructureItemInputDto[];
}

export class AssignEmployeeSalaryDto {
  @ApiProperty()
  @IsUUID('4')
  employeeId: string;

  @ApiProperty()
  @IsUUID('4')
  salaryStructureId: string;

  @ApiProperty()
  @IsDateString()
  effectiveFrom: string;

  @ApiProperty()
  @IsNumberString()
  annualCtc: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  revisionReason?: string;

  @ApiPropertyOptional({ default: 'NEW' })
  @IsOptional()
  @IsString()
  taxRegime = 'NEW';

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  pfApplicable = true;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  esiApplicable = true;

  @ApiPropertyOptional({ default: 'KA' })
  @IsOptional()
  @IsString()
  ptState = 'KA';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  componentOverrides?: Record<string, string>;
}

export class UpsertStatutoryRuleDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsDateString()
  effectiveFrom: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveTo?: string;

  @ApiProperty()
  @IsObject()
  ruleConfig: Record<string, unknown>;
}

export class CreatePayrollRunDto {
  @ApiProperty({ minimum: 1, maximum: 12 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month: number;

  @ApiProperty({ minimum: 2020, maximum: 2100 })
  @Type(() => Number)
  @IsInt()
  @Min(2020)
  @Max(2100)
  year: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class AddPayrollAdjustmentDto {
  @ApiProperty()
  @IsUUID('4')
  employeeId: string;

  @ApiProperty({ enum: SalaryComponentType })
  @IsEnum(SalaryComponentType)
  type: SalaryComponentType;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty()
  @IsNumberString()
  amount: string;

  @ApiProperty()
  @IsString()
  reason: string;
}

export class MarkPayrollPaidDto {
  @ApiProperty()
  @IsString()
  paymentReference: string;
}

export class ReversePayrollRunDto {
  @ApiProperty({ description: 'Audit reason for reversing this finalized/paid payroll run' })
  @IsString()
  reason: string;
}

export class UpsertTaxDeclarationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  employeeId?: string;

  @ApiProperty({ example: '2026-27' })
  @IsString()
  financialYear: string;

  @ApiPropertyOptional({ default: 'NEW', enum: ['NEW', 'OLD'] })
  @IsOptional()
  @IsString()
  taxRegime = 'NEW';

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @IsNumberString()
  section80C = '0';

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @IsNumberString()
  section80D = '0';

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @IsNumberString()
  hraExemption = '0';

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @IsNumberString()
  npsContribution = '0';

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @IsNumberString()
  otherExemptions = '0';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}
