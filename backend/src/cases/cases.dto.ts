import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { CASE_STATUSES, type CaseStatus, type ReporterType } from '../types.js';

/** Trim; an empty string counts as "not sent" so the optional check skips it (the LINE form may send ""). */
const trimmedOrMissing = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

/**
 * Body from ai-context/00_PROJECT.md: {line_user_id,message,lat,lng,people?,vulnerable?}
 * + optional reporter fields (Film 18 Nov): reporter_type, reporter_contact, address.
 * reporter_contact is personal data (PDPA): stored for signed-in staff only, never logged.
 */
export class CreateCaseDto {
  @IsString()
  @Length(1, 100)
  line_user_id: string;

  @IsString()
  @Length(1, 2000)
  message: string;

  @IsLatitude()
  lat: number;

  @IsLongitude()
  lng: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  people?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  vulnerable?: string[];

  /** 'self' = the victim reports, 'on_behalf' = someone reports for them. */
  @IsOptional()
  @IsIn(['self', 'on_behalf'])
  reporter_type?: ReporterType;

  /** Thai phone number, 9–10 digits. Spaces and dashes are removed first ("081-234-5678" is fine). */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') || undefined : value))
  @IsString()
  @Matches(/^\d{9,10}$/, { message: 'reporter_contact must be 9-10 digits' })
  reporter_contact?: string;

  /** Address typed by the reporter. If missing, the backend looks it up from lat/lng (Longdo). */
  @IsOptional()
  @Transform(trimmedOrMissing)
  @IsString()
  @Length(1, 300)
  address?: string;
}

export class ListCasesQuery {
  @IsOptional()
  @IsIn(CASE_STATUSES)
  status?: CaseStatus;
}

export const BACKUP_NEEDS = ['boat', 'ambulance', 'oxygen', 'usar', 'heavy_machinery', '4x4', 'foot_team', 'stretcher', 'other'];
export const BACKUP_REASONS = ['more_victims', 'equipment', 'injured', 'no_access', 'other'] as const;
export const BACKUP_URGENCIES = ['critical', 'urgent', 'normal'] as const;

/**
 * POST /api/cases/:id/backup accepts two bodies (leader-tools R3):
 * - old `{backup_note}` → 200 Case (dashboard today; keep until Noon switches)
 * - new `{needs[], count?, reason?, urgency?, meet_lat?, meet_lng?, note?}` → 200 {backup_request, case, suggested_teams, skipped_closer}
 */
export class BackupDto {
  @ValidateIf((o: BackupDto) => o.needs === undefined)
  @IsString()
  @Length(1, 500)
  backup_note?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(9)
  @IsIn(BACKUP_NEEDS, { each: true })
  needs?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  count?: number;

  @IsOptional()
  @IsIn(BACKUP_REASONS)
  reason?: (typeof BACKUP_REASONS)[number];

  @IsOptional()
  @IsIn(BACKUP_URGENCIES)
  urgency?: (typeof BACKUP_URGENCIES)[number];

  /** Meeting point (e.g. a dry road nearby). Default = case location. Send both or neither. */
  @ValidateIf((o: BackupDto) => o.meet_lat !== undefined || o.meet_lng !== undefined)
  @IsLatitude()
  meet_lat?: number;

  @ValidateIf((o: BackupDto) => o.meet_lat !== undefined || o.meet_lng !== undefined)
  @IsLongitude()
  meet_lng?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ListBackupQuery {
  @IsOptional()
  @IsIn(['open', 'accepted', 'arrived', 'closed', 'cancelled'])
  status?: string;
}

export class BackupStatusDto {
  @IsIn(['arrived', 'closed', 'cancelled'])
  status: 'arrived' | 'closed' | 'cancelled';
}

export class AssignDto {
  @IsUUID()
  member_id: string;
}

export class UpdateDto {
  @IsString()
  @Length(1, 2000)
  note: string;
}
