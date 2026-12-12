import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import type { ReporterType } from '../types.js';

const REPORTER: ReporterType[] = ['self', 'on_behalf'];

/**
 * PUT /api/line/drafts/:line_user_id — the whole draft (upsert). Fields left out or null are cleared.
 * Spec: .kiro/specs/line-chat-intake (Draft without timestamps; last_case_at may be sent).
 */
export class DraftDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(1000, { each: true })
  texts?: string[];

  /** send lat and lng together */
  @ValidateIf((o: DraftDto) => o.lat != null || o.lng != null)
  @IsLatitude()
  lat?: number | null;

  @ValidateIf((o: DraftDto) => o.lat != null || o.lng != null)
  @IsLongitude()
  lng?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string | null;

  @IsOptional()
  @IsIn(REPORTER)
  reporter_type?: ReporterType | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  pending_text?: string | null;

  @IsOptional()
  @IsUUID()
  last_case_id?: string | null;

  @IsOptional()
  @IsDateString()
  last_case_at?: string | null;

  /** ignored if sent: the server sets it */
  @IsOptional()
  updated_at?: unknown;

  /** ignored if sent: it is the URL parameter */
  @IsOptional()
  line_user_id?: unknown;
}

/** POST /api/cases/:id/followups */
export class FollowupDto {
  @IsString()
  @Length(1, 100)
  line_user_id: string;

  @ValidateIf((o: FollowupDto) => o.reporter_type === undefined || o.text !== undefined)
  @IsString()
  @Length(1, 1000)
  text?: string;

  @IsOptional()
  @IsIn(REPORTER)
  reporter_type?: ReporterType;
}
