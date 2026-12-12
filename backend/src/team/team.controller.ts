import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { SetEquipmentDto } from '../dispatch/dispatch.dto.js';
import type { Request } from 'express';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentMember } from '../auth/current-member.decorator.js';
import type { Member } from '../types.js';
import { clientIp } from '../common/rate-limit.js';
import { hashIp } from './join-code.js';
import { AddMemberDto, BasePhotoDoneDto, BasePhotoDto, JoinDto, UpdateMemberDto, UpdateTeamDto } from './team.dto.js';
import { TeamService } from './team.service.js';

/** Leader tools R1 + R2 (.kiro/specs/leader-tools/requirements.md, API table). Leader checks are in SQL. */
@Controller('team')
@UseGuards(AuthGuard)
export class TeamController {
  constructor(private readonly team: TeamService) {}

  @Get()
  get(@CurrentMember() m: Member) {
    return this.team.get(m);
  }

  @Patch()
  update(@CurrentMember() m: Member, @Body() dto: UpdateTeamDto) {
    return this.team.update(m, dto);
  }

  @Post('members')
  addMember(@CurrentMember() m: Member, @Body() dto: AddMemberDto) {
    return this.team.addMember(m, dto);
  }

  @Post('members/:id/invite')
  @HttpCode(200)
  invite(@CurrentMember() m: Member, @Param('id', ParseUUIDPipe) id: string) {
    return this.team.regenerateInvite(m, id);
  }

  @Patch('members/:id')
  updateMember(@CurrentMember() m: Member, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMemberDto) {
    return this.team.updateMember(m, id, dto);
  }

  /** stock list (whole list) → returns [{item, total, in_use, left}] */
  @Put('equipment')
  setEquipment(@CurrentMember() m: Member, @Body() dto: SetEquipmentDto) {
    return this.team.setEquipment(m, dto);
  }

  /** photo of the base: 1) signed upload link 2) PUT the file 3) done → the กอ.ปภ. sees it in the unit panel */
  @Post('base-photo')
  startBasePhoto(@CurrentMember() m: Member, @Body() dto: BasePhotoDto) {
    return this.team.startBasePhoto(m, dto);
  }

  @Post('base-photo/done')
  @HttpCode(200)
  finishBasePhoto(@CurrentMember() m: Member, @Body() dto: BasePhotoDoneDto) {
    return this.team.finishBasePhoto(m, dto.path);
  }

  /** leave the area (status offline). 409 HAS_ACTIVE_JOB while a case is open. Back: PATCH /team {status:"available"} */
  @Post('withdraw')
  @HttpCode(200)
  withdraw(@CurrentMember() m: Member) {
    return this.team.withdraw(m);
  }
}

/** Public: a new member uses the join code from their leader. Rate limited per IP in SQL (join_throttle). */
@Controller('join')
export class JoinController {
  constructor(private readonly team: TeamService) {}

  @Post()
  join(@Body() dto: JoinDto, @Req() req: Request) {
    return this.team.join(dto, hashIp(clientIp(req), req.socket.remoteAddress));
  }
}
