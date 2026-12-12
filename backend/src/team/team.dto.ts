import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import type { MemberRole, TeamStatus } from '../types.js';

const ROLES: MemberRole[] = ['leader', 'member'];
const TEAM_STATUSES: TeamStatus[] = ['available', 'busy', 'offline'];
const phone = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value);

/** PATCH /api/team — every field optional; send lat and lng together. */
export class UpdateTeamDto {
  @IsOptional()
  @IsIn(TEAM_STATUSES)
  status?: TeamStatus;

  /** e.g. ["boat","stretcher"]. [] clears all. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @Matches(/^[a-z0-9_]{1,30}$/, { each: true, message: 'capabilities must be short lowercase ids like boat, 4x4' })
  capabilities?: string[];

  @ValidateIf((o: UpdateTeamDto) => o.lng !== undefined || o.lat !== undefined)
  @IsLatitude()
  lat?: number;

  @ValidateIf((o: UpdateTeamDto) => o.lat !== undefined || o.lng !== undefined)
  @IsLongitude()
  lng?: number;
}

/** POST /api/team/members — the leader never sets an email or password (the member does at /api/join). */
export class AddMemberDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 100)
  name: string;

  /** Optional, 9–10 digits. "" = none. Visible to the team leader only. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? phone({ value }) || undefined : value))
  @Matches(/^\d{9,10}$/, { message: 'phone must be 9-10 digits' })
  phone?: string;

  @IsOptional()
  @IsIn(ROLES)
  role?: MemberRole;

  /** Accepted only so the current dashboard form does not get a 400; ignored. The member sets it at /api/join. */
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;
}

/** PATCH /api/team/members/:id */
export class UpdateMemberDto {
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsIn(ROLES)
  role?: MemberRole;

  /** "" or null clears it. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? phone({ value }) : value))
  @ValidateIf((o: UpdateMemberDto) => typeof o.phone === 'string' && o.phone !== '')
  @Matches(/^\d{9,10}$/, { message: 'phone must be 9-10 digits' })
  phone?: string | null;
}

/** POST /api/join (public). */
export class JoinDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\s/g, '') : value))
  @Matches(/^\d{6}$/, { message: 'join_code must be 6 digits' })
  join_code: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Length(8, 72)
  password: string;
}

/** POST /api/team/base-photo — the photo the leader is about to upload (photo rules: ≤ 10 MB, jpeg/png/webp/heic/heif) */
export class BasePhotoDto {
  @IsString()
  @MaxLength(40)
  content_type: string;

  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  size_bytes: number;
}

/** POST /api/team/base-photo/done — the path from the first call */
export class BasePhotoDoneDto {
  @IsString()
  @MaxLength(200)
  path: string;
}
