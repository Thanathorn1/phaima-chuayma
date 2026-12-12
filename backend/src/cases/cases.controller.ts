import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentMember } from '../auth/current-member.decorator.js';
import { IntakeKeyGuard } from '../auth/intake-key.guard.js';
import type { Member } from '../types.js';
import {
  AssignDto,
  BackupDto,
  BackupStatusDto,
  CreateCaseDto,
  ListBackupQuery,
  ListCasesQuery,
  UpdateDto,
} from './cases.dto.js';
import { CasesService } from './cases.service.js';
import { AcceptCaseDto } from '../dispatch/dispatch.dto.js';
import { DispatchService } from '../dispatch/dispatch.service.js';

/** Leader tools R3: backup requests on the map. Leaders only (checked in SQL). */
@Controller('backup-requests')
@UseGuards(AuthGuard)
export class BackupRequestsController {
  constructor(private readonly cases: CasesService) {}

  @Get()
  list(@CurrentMember() m: Member, @Query() q: ListBackupQuery) {
    return this.cases.listBackupRequests(m, q.status);
  }

  @Post(':id/accept')
  @HttpCode(200)
  accept(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.cases.acceptBackupRequest(id, m);
  }

  @Patch(':id')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: BackupStatusDto) {
    return this.cases.setBackupStatus(id, m, dto.status);
  }
}

/** API contract: ai-context/00_PROJECT.md. Change it only after telling the team. */
@Controller('cases')
export class CasesController {
  constructor(
    private readonly cases: CasesService,
    private readonly dispatch: DispatchService,
  ) {}

  @Post()
  @UseGuards(IntakeKeyGuard)
  create(@Body() dto: CreateCaseDto) {
    return this.cases.create(dto);
  }

  @Get()
  @UseGuards(AuthGuard)
  list(@CurrentMember() m: Member, @Query() q: ListCasesQuery) {
    return this.cases.list(m, q.status);
  }

  /** submission Layer 2: the "รอตรวจสอบ" queue. */
  @Get('screening')
  @UseGuards(AuthGuard)
  screening(@CurrentMember() m: Member) {
    return this.cases.screening(m);
  }

  @Post(':id/clear-review')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  clearReview(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.cases.clearScreening(id, m);
  }

  /** Reports merged into this case (oldest first). */
  @Get(':id/merged')
  @UseGuards(AuthGuard)
  merged(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.cases.mergedReports(id, m);
  }

  /** submission M4: undo a merge; the case comes back to the queue. */
  @Post(':id/unmerge')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  unmerge(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.cases.unmerge(id, m);
  }

  /**
   * command-center R3.6 self-pick (or confirming the centre's offer to this unit). Body optional:
   * `{people?, equipment?}`. Returns the Case as before, plus `dispatch`, `label`, `capacity`, `mission_token/url`.
   */
  @Post(':id/accept')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  accept(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: AcceptCaseDto) {
    return this.dispatch.selfAccept(m, id, dto);
  }

  @Post(':id/backup')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  backup(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: BackupDto) {
    return this.cases.backup(id, m, dto);
  }

  @Post(':id/join')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  join(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.cases.join(id, m);
  }

  @Post(':id/assign')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  assign(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: AssignDto) {
    return this.cases.assign(id, m, dto.member_id);
  }

  @Post(':id/updates')
  @UseGuards(AuthGuard)
  addUpdate(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: UpdateDto) {
    return this.cases.addUpdate(id, m, dto.note);
  }

  @Post(':id/close')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  close(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.cases.close(id, m);
  }
}
