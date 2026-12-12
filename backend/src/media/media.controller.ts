import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { Request } from 'express';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentMember } from '../auth/current-member.decorator.js';
import { IntakeKeyGuard } from '../auth/intake-key.guard.js';
import { ApiError } from '../common/api-error.js';
import { assertCaseVisible } from '../common/case-access.js';
import { limitPublic } from '../common/rate-limit.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { TOKEN_RE } from '../integrations/links.js';
import type { Member } from '../types.js';
import { MAX_NOTE, MAX_VIDEO_BYTES, type MediaKind } from './media-rules.js';
import { MediaService } from './media.service.js';

/** POST …/media — a note, or a photo/video (then PUT the file to upload.url and call …/done). */
export class StartMediaDto {
  @IsIn(['photo', 'video', 'note'])
  kind: MediaKind;

  /** photo: image/jpeg|png|webp|heic|heif · video: video/mp4|quicktime|webm|3gpp */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  content_type?: string;

  /** bytes of the file the phone will upload (photo ≤ 10 MB, video ≤ 25 MB) */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_VIDEO_BYTES)
  size_bytes?: number;

  /** optional caption for a file, required for a note */
  @IsOptional()
  @IsString()
  @MaxLength(MAX_NOTE)
  note?: string;
}

/** Units and the กอ.ปภ. (signed in). */
@Controller()
@UseGuards(AuthGuard)
export class StaffMediaController {
  constructor(
    private readonly media: MediaService,
    private readonly supabase: SupabaseService,
  ) {}

  @Post('cases/:id/media')
  async start(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Body() dto: StartMediaDto) {
    await assertCaseVisible(this.supabase, m, id);
    return this.media.start(id, { member: m }, dto);
  }

  @Post('media/:id/done')
  @HttpCode(200)
  done(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.media.done(id, { member: m });
  }

  @Get('cases/:id/media')
  async list(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    await assertCaseVisible(this.supabase, m, id);
    return this.media.list(id);
  }

  /** The case chat: status changes + notes + photos/videos from units, the centre and the reporter, oldest first. */
  @Get('cases/:id/chat')
  async chat(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    await assertCaseVisible(this.supabase, m, id);
    return this.media.chat(id);
  }
}

/** The reporter, from the tracking page (no login: the 64-hex tracking token is the key). Sees only their own. */
@Controller('track/:token/media')
export class ReporterMediaController {
  constructor(private readonly media: MediaService) {}

  private async caseOf(token: string, req: Request): Promise<string> {
    limitPublic(req);
    if (!TOKEN_RE.test(token)) throw new ApiError('NOT_FOUND', 'link not found');
    return this.media.caseOfTrackToken(token);
  }

  @Post()
  async start(@Param('token') token: string, @Req() req: Request, @Body() dto: StartMediaDto) {
    const caseId = await this.caseOf(token, req);
    return this.media.start(caseId, { reporterOf: caseId }, dto);
  }

  @Post(':id/done')
  @HttpCode(200)
  async done(@Param('token') token: string, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const caseId = await this.caseOf(token, req);
    return this.media.done(id, { reporterOf: caseId });
  }

  @Get()
  async list(@Param('token') token: string, @Req() req: Request) {
    return this.media.list(await this.caseOf(token, req), true);
  }
}

/** The LINE server (x-intake-key), e.g. an image or video the reporter sends in the chat. Counts as the reporter. */
@Controller('line')
@UseGuards(IntakeKeyGuard)
export class LineMediaController {
  constructor(private readonly media: MediaService) {}

  @Post('cases/:id/media')
  start(@Param('id', ParseUUIDPipe) id: string, @Body() dto: StartMediaDto) {
    return this.media.start(id, { reporterOf: id }, dto);
  }

  @Post('cases/:id/media/:mediaId/done')
  @HttpCode(200)
  done(@Param('id', ParseUUIDPipe) id: string, @Param('mediaId', ParseUUIDPipe) mediaId: string) {
    return this.media.done(mediaId, { reporterOf: id });
  }

  /**
   * A photo/video the reporter sends in the LINE chat: the server finds their newest case (open or closed < 24 h).
   * 404 NOT_FOUND = no case yet → the bot asks them to report first.
   */
  @Post('users/:lineUserId/media')
  async startForUser(@Param('lineUserId') uid: string, @Body() dto: StartMediaDto) {
    const caseId = await this.media.caseOfLineUser(lineUid(uid));
    return { case_id: caseId, ...(await this.media.start(caseId, { reporterOf: caseId }, dto)) };
  }
}

/** LINE user ids are U + 32 hex. */
function lineUid(raw: string): string {
  if (!/^U[0-9a-f]{32}$/i.test(raw)) throw new ApiError('VALIDATION', 'invalid LINE user id');
  return raw;
}
