import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export const MAX_REPORTS_PER_SYNC = 500;

export class BeaconReportDto {
  /** The 18-byte BLE manufacturer data, as 36 hex chars (company ID not included). */
  @Matches(/^[0-9a-fA-F]{36}$/, { message: 'payload must be 36 hex chars (18 bytes)' })
  payload: string;

  /** When this relay heard the packet (relay clock, ISO 8601). */
  @IsISO8601({ strict: true })
  seen_at: string;

  @IsOptional()
  @IsInt()
  @Min(-127)
  @Max(20)
  rssi?: number;
}

export class SyncBeaconsDto {
  /** Random install ID of the relay app. Not a person. */
  @Matches(/^[A-Za-z0-9_-]{8,64}$/, { message: 'relay_id must be 8-64 chars of A-Z a-z 0-9 _ -' })
  relay_id: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_REPORTS_PER_SYNC)
  @ValidateNested({ each: true })
  @Type(() => BeaconReportDto)
  reports: BeaconReportDto[];
}
