import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateCompanyProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nameCn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  nameEn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  addressCn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  addressEn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  website?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  verifyBaseUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(3_000_000)
  logoDataUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(3_000_000)
  stampDataUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  stampEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  stampLabel?: string | null;
}

export class RevokeVerificationDto {
  @IsString()
  @MaxLength(300)
  reason: string;
}

export class RevokeDocumentDto extends RevokeVerificationDto {
  @IsString()
  shipmentId: string;

  @IsString()
  docType: string;

  @IsString()
  docNo: string;
}
