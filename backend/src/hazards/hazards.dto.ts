import { Type } from 'class-transformer';
import { IsIn, IsInt, IsLatitude, IsLongitude, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { HAZARDS, type HazardType } from '../types.js';

export class DeclareZoneDto {
  @IsString()
  @Length(1, 200)
  name: string;

  @IsIn(HAZARDS)
  hazard_type: HazardType;

  @IsLatitude()
  lat: number;

  @IsLongitude()
  lng: number;

  @IsInt()
  @Min(100)
  @Max(100000)
  radius_m: number;
}

export const SUGGESTION_STATUSES = ['pending', 'merged', 'rejected', 'unmerged'] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

export class ListSuggestionsQuery {
  @IsOptional()
  @IsIn(SUGGESTION_STATUSES)
  status?: SuggestionStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}
