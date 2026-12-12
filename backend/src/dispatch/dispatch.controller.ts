import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentMember } from '../auth/current-member.decorator.js';
import { ApiError } from '../common/api-error.js';
import type { Member } from '../types.js';
import {
  CompleteDto,
  CountsDto,
  CreateTeamDto,
  DeclineDto,
  DestinationDto,
  DispatchCaseDto,
  DispatchStatusDto,
  ListDispatchQuery,
  LocationDto,
  ReasonDto,
  ReportQuery,
  SettingsDto,
  TakeJobDto,
} from './dispatch.dto.js';
import { DispatchService } from './dispatch.service.js';
import { reportCsv, reportText, thaiDayRange } from './report-format.js';

/** กอ.ปภ. command centre. Who may do what is checked in SQL (NOT_DISPATCHER / NOT_LEADER / NOT_YOUR_TEAM). */
@Controller('command')
@UseGuards(AuthGuard)
export class CommandController {
  constructor(private readonly dispatch: DispatchService) {}

  /** R1 map + side panel: every unit with status, base, live job positions, "เหลือ x/y", open jobs, late answers */
  @Get('overview')
  overview(@CurrentMember() m: Member) {
    return this.dispatch.overview(m);
  }

  /** R2 register a unit (dispatcher) → join code for the leader, once */
  @Post('teams')
  register(@CurrentMember() m: Member, @Body() dto: CreateTeamDto) {
    return this.dispatch.registerUnit(m, dto);
  }

  @Patch('settings')
  settings(@CurrentMember() m: Member, @Body() dto: SettingsDto) {
    return this.dispatch.setSelfAccept(m, dto.self_accept_allowed);
  }
}

@Controller('teams/:id')
@UseGuards(AuthGuard)
export class TeamCountsController {
  constructor(private readonly dispatch: DispatchService) {}

  /** R6a.5/6 +/− people and equipment with a reason → new capacity ("เหลือ 6/8 คน · เรือ 2/3") */
  @Patch('counts')
  counts(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: CountsDto) {
    return this.dispatch.setCounts(m, id, dto);
  }
}

@Controller('cases/:id')
@UseGuards(AuthGuard)
export class CaseDispatchController {
  constructor(private readonly dispatch: DispatchService) {}

  /** R1.4 the centre gives the case to a unit (pick it from teams-eta) */
  @Post('dispatch')
  dispatchCase(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: DispatchCaseDto) {
    return this.dispatch.dispatchCase(m, id, dto);
  }

  @Post('request')
  request(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: TakeJobDto) {
    return this.dispatch.request(m, id, dto);
  }
}

@Controller('dispatches')
@UseGuards(AuthGuard)
export class DispatchesController {
  constructor(private readonly dispatch: DispatchService) {}

  @Get()
  list(@CurrentMember() m: Member, @Query() q: ListDispatchQuery) {
    return this.dispatch.list(m, q);
  }

  @Post(':id/approve')
  @HttpCode(200)
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.dispatch.approve(m, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: ReasonDto) {
    return this.dispatch.cancel(m, id, dto.reason);
  }

  /** R3.2 "ยืนยันรับเคส" with people + equipment → mission link (once) + LINE to the reporter */
  @Post(':id/accept')
  @HttpCode(200)
  accept(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: TakeJobDto) {
    return this.dispatch.accept(m, id, dto);
  }

  /** people + equipment for an accepted job, before "ออกเดินทาง" (a self-picked job, or a change) → the centre sees what is left */
  @Post(':id/crew')
  @HttpCode(200)
  crew(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: TakeJobDto) {
    return this.dispatch.setCrew(m, id, dto);
  }

  /** R3.3 decline with a reason → case back to the centre */
  @Post(':id/decline')
  @HttpCode(200)
  decline(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: DeclineDto) {
    return this.dispatch.decline(m, id, dto);
  }

  @Post(':id/status')
  @HttpCode(200)
  status(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: DispatchStatusDto) {
    return this.dispatch.setStatus(m, id, dto);
  }

  @Post(':id/complete')
  @HttpCode(200)
  complete(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: CompleteDto) {
    return this.dispatch.complete(m, id, dto);
  }

  /** R4 GPS from the responder phone (every 10–15 s while on the case) */
  @Post(':id/location')
  @HttpCode(200)
  location(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: LocationDto) {
    return this.dispatch.location(m, id, dto);
  }

  /** R3.8 revoke + remake the mission link */
  @Post(':id/mission-link')
  @HttpCode(200)
  missionLink(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.dispatch.renewMission(m, id);
  }
}

/** R6b hospitals / shelters set by the centre */
@Controller('destinations')
@UseGuards(AuthGuard)
export class DestinationsController {
  constructor(private readonly dispatch: DispatchService) {}

  @Get()
  list(@CurrentMember() m: Member) {
    return this.dispatch.destinations(m);
  }

  @Post()
  add(@CurrentMember() m: Member, @Body() dto: DestinationDto) {
    return this.dispatch.upsertDestination(m, null, dto);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: DestinationDto) {
    return this.dispatch.upsertDestination(m, id, dto);
  }
}

/** R7a daily summary (dispatcher). ?format=csv for Excel, ?format=text to paste into a LINE group. */
@Controller('reports')
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(private readonly dispatch: DispatchService) {}

  @Get('summary')
  async summary(@CurrentMember() m: Member, @Query() q: ReportQuery, @Res({ passthrough: true }) res: Response) {
    let range: { from: Date; to: Date };
    try {
      range = thaiDayRange(q.from, q.to);
    } catch {
      throw new ApiError('VALIDATION', 'from/to must be YYYY-MM-DD and to must not be before from');
    }
    const { from, to } = range;
    const data = (await this.dispatch.report(m, from, to, q.team_id, q.hazard)) as Record<string, unknown>;
    if (q.format === 'csv') {
      res.setHeader('content-type', 'text/csv; charset=utf-8');
      res.setHeader('content-disposition', `attachment; filename="summary-${q.from ?? 'today'}.csv"`);
      return reportCsv(data);
    }
    if (q.format === 'text') {
      res.setHeader('content-type', 'text/plain; charset=utf-8');
      return reportText(data);
    }
    return data;
  }
}
