import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsOptional } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard.js';
import { ApiError } from '../common/api-error.js';
import { assertCaseVisible } from '../common/case-access.js';
import { BACKUP_NEEDS } from '../cases/cases.dto.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { RoutingService } from './routing.service.js';
import { CurrentMember } from '../auth/current-member.decorator.js';
import type { Member } from '../types.js';

type Capacity = {
  people_total: number | null;
  people_out: number;
  people_left: number | null;
  equipment: { item: string; total: number; in_use: number; left: number }[];
  label: string | null;
};

export class TeamsEtaQuery {
  /** e.g. ?needs=boat,stretcher · default = what the case's hazard needs (hazard_profiles) */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').map((s) => s.trim()).filter(Boolean) : value))
  @IsArray()
  @IsIn(BACKUP_NEEDS, { each: true })
  needs?: string[];

  /** default true: busy/offline teams are left out */
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  available_only?: boolean;
}

/** Signed-in staff. Replaces the straight lines on the map with road distance + travel time. */
@Controller('cases/:id')
@UseGuards(AuthGuard)
export class RoutingController {
  constructor(
    private readonly routing: RoutingService,
    private readonly supabase: SupabaseService,
  ) {}

  @Get('teams-eta')
  async teamsEta(@Param('id', ParseUUIDPipe) id: string, @Query() q: TeamsEtaQuery, @CurrentMember() m: Member) {
    await assertCaseVisible(this.supabase, m, id);
    const db = this.supabase.admin;
    const { data: c, error } = await db
      .from('cases')
      .select('lat, lng, hazard_type, case_units(team_id)')
      .eq('id', id)
      .maybeSingle<{ lat: number | null; lng: number | null; hazard_type: string; case_units: { team_id: string }[] }>();
    if (error) throw ApiError.fromDb(error);
    if (!c) throw new ApiError('NOT_FOUND', 'case not found');
    if (c.lat === null || c.lng === null) throw new ApiError('NO_LOCATION', 'this case has no location');

    let needs = q.needs;
    if (!needs) {
      const hp = await db
        .from('hazard_profiles')
        .select('required_capabilities')
        .eq('hazard_type', c.hazard_type)
        .maybeSingle<{ required_capabilities: string[] }>();
      needs = hp.data?.required_capabilities ?? [];
    }
    const teams = await this.routing.rankTeams(
      { lat: c.lat, lng: c.lng },
      { needs, onlyAvailable: q.available_only ?? true, excludeTeamIds: c.case_units.map((u) => u.team_id) },
    );
    // command-center R3.7 / R6a.2: "เหลือ 6/8 คน · เรือ 2/3" on each unit; missing = needed kind with nothing left
    const cap = await db.rpc('team_capacity', { p_member_id: m.id, p_team_ids: teams.map((t) => t.team.id) });
    const byTeam = (cap.error ? {} : cap.data) as Record<string, Capacity>;
    return {
      needs,
      teams: teams.map((t) => {
        const capacity = byTeam[t.team.id] ?? null;
        const stock = capacity?.equipment ?? [];
        const missing = stock.length === 0
          ? t.missing
          : needs!.filter((n) => n !== 'other' && !stock.some((e) => e.item === n && e.left > 0));
        return { ...t, capacity, missing, no_people_left: capacity?.people_left === 0 };
      }),
    };
  }
}
