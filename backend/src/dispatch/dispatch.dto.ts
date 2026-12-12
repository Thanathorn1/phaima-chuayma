import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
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
  ValidateNested,
} from 'class-validator';
import { DISPATCH_STATUSES, OUTCOMES, TEAM_KINDS, type DispatchStatus, type Outcome, type TeamKind } from '../types.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const ITEM_ID = /^[a-z0-9_]{1,30}$/;

export class EquipmentItemDto {
  /** id like boat, stretcher, oxygen, 4x4 */
  @Matches(ITEM_ID, { message: 'item must be a short lowercase id like boat' })
  item: string;

  @IsInt()
  @Min(1)
  @Max(1000)
  qty: number;
}

/** PUT /api/team/equipment — the whole stock list */
export class SetEquipmentDto {
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => EquipmentItemDto)
  items: EquipmentItemDto[];
}

/** POST /api/dispatches/:id/accept · POST /api/cases/:id/request */
export class TakeJobDto {
  /** how many people the unit sends */
  @IsInt()
  @Min(1)
  @Max(500)
  people: number;

  /** what the unit takes; the centre sees what is left */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => EquipmentItemDto)
  equipment?: EquipmentItemDto[];

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** POST /api/cases/:id/accept (R3.6 self-pick). Body optional so the old dashboard call `{}` keeps working. */
export class AcceptCaseDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  people?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => EquipmentItemDto)
  equipment?: EquipmentItemDto[];
}

/** one kind with a new total (0 = remove) */
export class CountItemDto {
  @Matches(ITEM_ID, { message: 'item must be a short lowercase id like boat' })
  item: string;

  @IsInt()
  @Min(0)
  @Max(1000)
  qty: number;
}

/** PATCH /api/teams/:id/counts (R6a.5/6) */
export class CountsDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  people_total?: number;

  /** only the kinds that change, with the new total */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => CountItemDto)
  equipment?: CountItemDto[];

  /** ได้รับสนับสนุนเพิ่ม / ส่งคืน / เสียหาย / แก้ตัวเลขผิด / อื่น ๆ */
  @IsIn(['supported', 'returned', 'damaged', 'fix', 'other'])
  reason: 'supported' | 'returned' | 'damaged' | 'fix' | 'other';

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  note?: string;
}

/** POST /api/dispatches/:id/decline (R3.3) */
export class DeclineDto {
  /** ไม่มีอุปกรณ์ / คนไม่พอ / ติดเหตุอื่น / อื่น ๆ (other needs a note) */
  @IsIn(['no_equipment', 'no_people', 'busy', 'other'])
  reason: 'no_equipment' | 'no_people' | 'busy' | 'other';

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  note?: string;
}

/** POST /api/dispatches/:id/location (R4) */
export class LocationDto {
  @IsLatitude()
  lat: number;

  @IsLongitude()
  lng: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  accuracy_m?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(360)
  heading?: number;
}

/** POST /api/destinations · PATCH /api/destinations/:id (R6b) */
export class DestinationDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 200)
  name?: string;

  @IsOptional()
  @IsIn(['hospital', 'shelter', 'supply_point', 'other'])
  kind?: 'hospital' | 'shelter' | 'supply_point' | 'other';

  @ValidateIf((o: DestinationDto) => o.lat !== undefined || o.lng !== undefined)
  @IsLatitude()
  lat?: number;

  @ValidateIf((o: DestinationDto) => o.lat !== undefined || o.lng !== undefined)
  @IsLongitude()
  lng?: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  capacity?: number;

  /** เปิด / เต็ม / ปิด */
  @IsOptional()
  @IsIn(['open', 'full', 'closed'])
  status?: 'open' | 'full' | 'closed';

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  status_note?: string;
}

/** GET /api/reports/summary (R7a). Dates are Thai days (YYYY-MM-DD); default = today. */
export class ReportQuery {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @IsOptional()
  @IsUUID()
  team_id?: string;

  @IsOptional()
  @IsIn(['flood', 'earthquake', 'wildfire', 'landslide', 'storm', 'other'])
  hazard?: string;

  @IsOptional()
  @IsIn(['json', 'csv', 'text'])
  format?: 'json' | 'csv' | 'text';
}

/** POST /api/cases/:id/dispatch (centre) */
export class DispatchCaseDto {
  @IsUUID()
  team_id: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ReasonDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  reason?: string;
}

/** POST /api/dispatches/:id/status — anyone in the unit */
export class DispatchStatusDto {
  @IsIn(['en_route', 'on_scene', 'transporting', 'problem'])
  status: Extract<DispatchStatus, 'en_route' | 'on_scene' | 'transporting' | 'problem'>;

  /** e.g. "เรือจอดแล้ว" · required for problem (เรือเสีย / ถนนขาด / น้ำแรงเข้าไม่ได้ / คนเจ็บเพิ่ม / …) */
  @ValidateIf((o: DispatchStatusDto) => o.status === 'problem' || o.note !== undefined)
  @Transform(trim)
  @IsString()
  @Length(1, 500)
  note?: string;
}

const NEEDS_DESTINATION: Outcome[] = ['hospital', 'evacuated', 'handed_over'];

/** POST /api/dispatches/:id/complete — leader */
export class CompleteDto {
  @IsIn(OUTCOMES)
  outcome: Outcome;

  /** from the centre's list (R6b); must be "open" */
  @IsOptional()
  @IsUUID()
  destination_id?: string;

  /** a place not on the list: name (+ pin). One of destination_id / destination is required for hospital, evacuated, handed_over */
  @ValidateIf((o: CompleteDto) => (NEEDS_DESTINATION.includes(o.outcome) && !o.destination_id) || o.destination !== undefined)
  @Transform(trim)
  @IsString()
  @Length(1, 200)
  destination?: string;

  @ValidateIf((o: CompleteDto) => o.destination_lat !== undefined || o.destination_lng !== undefined)
  @IsLatitude()
  destination_lat?: number;

  @ValidateIf((o: CompleteDto) => o.destination_lat !== undefined || o.destination_lng !== undefined)
  @IsLongitude()
  destination_lng?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  people_helped?: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** POST /api/command/teams — R2 the centre registers a unit and its leader */
export class CreateTeamDto {
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  name: string;

  /** มาจากที่ไหน: หน่วยงานต้นสังกัด / อำเภอ จังหวัด */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  org_name?: string;

  /** จำนวนสมาชิก, e.g. 8 */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  people_total?: number;

  /** อุปกรณ์ + จำนวน, e.g. [{item:"boat",qty:3},{item:"life_jacket",qty:20}] */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => EquipmentItemDto)
  equipment?: EquipmentItemDto[];

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  zone?: string;

  @IsOptional()
  @IsIn(TEAM_KINDS.filter((k) => k !== 'command'))
  kind?: TeamKind;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @Matches(ITEM_ID, { each: true })
  capabilities?: string[];

  @ValidateIf((o: CreateTeamDto) => o.lat !== undefined || o.lng !== undefined)
  @IsLatitude()
  lat?: number;

  @ValidateIf((o: CreateTeamDto) => o.lat !== undefined || o.lng !== undefined)
  @IsLongitude()
  lng?: number;

  @Transform(trim)
  @IsString()
  @Length(1, 100)
  leader_name: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') || undefined : value))
  @Matches(/^\d{9,10}$/, { message: 'leader_phone must be 9-10 digits' })
  leader_phone?: string;

  /**
   * Film 21 Nov: the centre may set the leader's first password, so the leader logs in at once with phone + password
   * (no join code). Needs leader_phone. Not stored by us (Supabase Auth hashes it); never logged.
   */
  @IsOptional()
  @ValidateIf((o: CreateTeamDto) => o.leader_password !== undefined)
  @IsString()
  @Length(8, 72)
  leader_password?: string;
}

/** PATCH /api/command/settings */
export class SettingsDto {
  /** spec R3.6: self-pick is allowed (true, default). false = only the centre gives out cases */
  @IsBoolean()
  self_accept_allowed: boolean;
}

export class ListDispatchQuery {
  @IsOptional()
  @IsIn(DISPATCH_STATUSES)
  status?: DispatchStatus;

  @IsOptional()
  @IsUUID()
  case_id?: string;

  /** "open" = requested, offered, accepted, en_route, on_scene, transporting, problem */
  @IsOptional()
  @IsIn(['open'])
  state?: 'open';
}
