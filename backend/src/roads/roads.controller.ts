import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsNumber, IsOptional, Max, Min } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentMember } from '../auth/current-member.decorator.js';
import { assertCaseVisible } from '../common/case-access.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type { Member } from '../types.js';
import { RoadsService } from './roads.service.js';

export class RadiusQuery {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(10)
  radius_km?: number;
}

/**
 * Signed-in staff only. Never blocks the case screen: failures are 503 and the dashboard hides the panel.
 * GET /cases/:id/cameras was removed 21 Nov (404 now; the dashboard already treats that as "no panel").
 */
@Controller('cases/:id')
@UseGuards(AuthGuard)
export class RoadsController {
  constructor(
    private readonly roads: RoadsService,
    private readonly supabase: SupabaseService,
  ) {}

  @Get('road-events')
  async roadEvents(@Param('id', ParseUUIDPipe) id: string, @Query() q: RadiusQuery, @CurrentMember() m: Member) {
    await assertCaseVisible(this.supabase, m, id);
    return this.roads.roadEvents(id, q.radius_km ?? 10);
  }
}
