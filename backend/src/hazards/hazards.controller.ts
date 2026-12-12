import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentMember } from '../auth/current-member.decorator.js';
import type { Member } from '../types.js';
import { DeclareZoneDto, ListSuggestionsQuery } from './hazards.dto.js';
import { HazardsService } from './hazards.service.js';

/**
 * Submission M12 (hazard profiles), M7 (declared hazard zones) and M4 (duplicate suggestions).
 * All routes need a signed-in staff member; writes need a leader (checked in SQL).
 */
@Controller()
@UseGuards(AuthGuard)
export class HazardsController {
  constructor(private readonly hazards: HazardsService) {}

  @Get('hazard-profiles')
  profiles() {
    return this.hazards.profiles();
  }

  @Get('hazard-zones')
  zones() {
    return this.hazards.activeZones();
  }

  @Post('hazard-zones')
  declareZone(@CurrentMember() m: Member, @Body() dto: DeclareZoneDto) {
    return this.hazards.declareZone(m, dto);
  }

  @Post('hazard-zones/:id/end')
  @HttpCode(200)
  endZone(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.hazards.endZone(id, m);
  }

  @Get('merge-suggestions')
  suggestions(@CurrentMember() m: Member, @Query() q: ListSuggestionsQuery) {
    return this.hazards.suggestions(m, q.status ?? 'pending', q.limit ?? 100);
  }

  @Post('merge-suggestions/:id/confirm')
  @HttpCode(200)
  confirm(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.hazards.confirmMerge(id, m);
  }

  @Post('merge-suggestions/:id/reject')
  @HttpCode(200)
  reject(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.hazards.rejectMerge(id, m);
  }
}
