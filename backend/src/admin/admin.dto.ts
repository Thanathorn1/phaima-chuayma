import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, ValidateIf } from 'class-validator';

const phone = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value);

/** POST /api/admin/users */
export class AddAdminUserDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 80)
  name: string;

  /** 9–10 digits. Needed for a leader / member. A กอ.ปภ. gives a phone, or an email + password. "" = none. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? phone({ value }) || undefined : value))
  @Matches(/^\d{9,10}$/, { message: 'phone must be 9-10 digits' })
  phone?: string;

  @IsIn(['dispatcher', 'leader', 'member'])
  role: 'dispatcher' | 'leader' | 'member';

  @IsUUID()
  center_id: string;

  /** the unit, required for a leader / member (it must belong to center_id) */
  @IsOptional()
  @ValidateIf((o: AddAdminUserDto) => o.team_id !== null && o.team_id !== '')
  @IsUUID()
  team_id?: string | null;

  /** กอ.ปภ. only, together with password */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() || undefined : value))
  @IsEmail()
  @MaxLength(254)
  email?: string;

  /** กอ.ปภ. only: with it the login is created at once and no join code is made */
  @IsOptional()
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsString()
  @Length(8, 72)
  password?: string;
}

/** PATCH /api/admin/users/:id. Role can only swap between leader and member. */
export class UpdateAdminUserDto {
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsIn(['leader', 'member'])
  role?: 'leader' | 'member';
}
