import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { IntakeKeyGuard } from '../auth/intake-key.guard.js';
import { ApiError } from '../common/api-error.js';
import { DraftDto, FollowupDto } from './line.dto.js';
import { LineService } from './line.service.js';

function lineUid(v: string): string {
  if (!v || v.length > 100) throw new ApiError('VALIDATION', 'line_user_id must be 1-100 characters');
  return v;
}

/** LINE chat intake drafts. Only the LINE service (x-intake-key). */
@Controller('line/drafts')
@UseGuards(IntakeKeyGuard)
export class LineDraftsController {
  constructor(private readonly line: LineService) {}

  @Get(':lineUserId')
  get(@Param('lineUserId') id: string) {
    return this.line.getDraft(lineUid(id));
  }

  @Put(':lineUserId')
  put(@Param('lineUserId') id: string, @Body() dto: DraftDto) {
    return this.line.putDraft(lineUid(id), dto);
  }

  @Delete(':lineUserId')
  @HttpCode(204)
  async remove(@Param('lineUserId') id: string) {
    await this.line.deleteDraft(lineUid(id));
  }
}

/** GET /api/line/latest-case/:lineUserId — the reporter's latest case + tracking link (rich menu button). */
@Controller('line/latest-case')
@UseGuards(IntakeKeyGuard)
export class LatestCaseController {
  constructor(private readonly line: LineService) {}
  @Get(':lineUserId')
  get(@Param('lineUserId') id: string) {
    return this.line.latestCase(lineUid(id));
  }
}

/** POST /api/cases/:id/followups — reporter adds to their own case from LINE. */
@Controller('cases/:id/followups')
@UseGuards(IntakeKeyGuard)
export class FollowupsController {
  constructor(private readonly line: LineService) {}

  @Post()
  @HttpCode(200)
  add(@Param('id', ParseUUIDPipe) id: string, @Body() dto: FollowupDto) {
    return this.line.followup(id, dto);
  }
}
