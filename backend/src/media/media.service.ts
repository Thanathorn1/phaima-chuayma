import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type { Member } from '../types.js';
import { type ChatItem, mergeChat, type UpdateRow } from './chat.js';
import {
  BUCKET,
  checkFile,
  MAX_PHOTO_BYTES,
  MAX_VIDEO_BYTES,
  type MediaKind,
  senderLabel,
  storagePath,
  VIEW_SECONDS,
} from './media-rules.js';

interface MediaRow {
  id: string;
  case_id: string;
  kind: MediaKind;
  by_reporter: boolean;
  member_id: string | null;
  team_id: string | null;
  storage_path: string | null;
  content_type: string | null;
  size_bytes: number | null;
  note: string | null;
  status: 'pending' | 'ready';
  created_at: string;
  team?: { name: string } | null;
}

export interface MediaView {
  id: string;
  kind: MediaKind;
  note: string | null;
  sender: string;
  by_reporter: boolean;
  team_name: string | null;
  /** who sent it (staff only; null for the reporter) — lets the chat put "my" messages on the right */
  member_id: string | null;
  content_type: string | null;
  size_bytes: number | null;
  created_at: string;
  /** signed view link, valid VIEW_SECONDS; null for a note (or if signing failed) */
  url: string | null;
}

export interface StartInput {
  kind: MediaKind;
  content_type?: string;
  size_bytes?: number;
  note?: string;
}

/** Who is adding: a signed-in staff member, or the reporter (tracking link / LINE server, checked by the caller). */
export type Uploader = { member: Member } | { reporterOf: string };

/** A reporter's LINE photo/video goes to their newest case that is open or closed less than 24 h ago. */
const LINE_CASE_HOURS = 24;

/**
 * Case photos / videos / notes (21 Nov). The phone uploads the file straight to Supabase Storage with a signed upload
 * link (Vercel functions take at most ~4.5 MB, so a video cannot go through the API), then calls done().
 * Files are private; only short signed view links leave the API.
 */
@Injectable()
export class MediaService {
  private readonly log = new Logger(MediaService.name);

  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.admin;
  }

  /** Step 1. A note is saved at once; a file gets a row (pending) + a signed upload link for PUT. */
  async start(caseId: string, who: Uploader, dto: StartInput) {
    const memberId = 'member' in who ? who.member.id : null;
    if ('reporterOf' in who && who.reporterOf !== caseId) throw new ApiError('NOT_FOUND', 'case not found');

    if (dto.kind === 'note') {
      if (!dto.note?.trim()) throw new ApiError('VALIDATION', 'note is required');
      if (dto.content_type || dto.size_bytes) throw new ApiError('VALIDATION', 'a note has no file');
      const row = await this.add(caseId, memberId, 'note', null, null, null, dto.note);
      return { media: await this.view(row) };
    }

    const file = checkFile(dto.kind, dto.content_type, dto.size_bytes);
    if (!file.ok) throw new ApiError(file.code, file.message);
    const path = storagePath(caseId, randomUUID(), file.ext);
    const row = await this.add(caseId, memberId, dto.kind, path, dto.content_type!.toLowerCase(), dto.size_bytes!, dto.note);

    const { data, error } = await this.db.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error || !data) {
      await this.db.from('case_media').delete().eq('id', row.id);
      this.log.warn(`upload link failed: ${error?.message?.slice(0, 80)}`);
      throw new ApiError('STORAGE_UNAVAILABLE', 'file storage is not available right now');
    }
    return {
      media: { id: row.id, kind: row.kind, status: row.status },
      upload: {
        method: 'PUT',
        url: data.signedUrl,
        headers: { 'content-type': row.content_type },
        expires_in: 7200,
      },
    };
  }

  /** Step 2. Check the object really is there (size + type), then mark it ready. */
  async done(mediaId: string, who: Uploader): Promise<MediaView> {
    const { data: row, error } = await this.db
      .from('case_media')
      .select('*, team:teams(name)')
      .eq('id', mediaId)
      .maybeSingle<MediaRow>();
    if (error) throw ApiError.fromDb(error);
    const mine = row && ('member' in who
      ? row.member_id === who.member.id || (who.member.role === 'dispatcher' && !row.by_reporter)
      : row.by_reporter && row.case_id === who.reporterOf);
    if (!row || !mine) throw new ApiError('NOT_FOUND', 'media not found');
    if (row.status === 'ready') return this.view(row);
    if (!row.storage_path) throw new ApiError('VALIDATION', 'a note has no file');

    const [folder, name] = row.storage_path.split('/');
    const { data: objs, error: lErr } = await this.db.storage.from(BUCKET).list(folder, { search: name, limit: 5 });
    if (lErr) throw new ApiError('STORAGE_UNAVAILABLE', 'file storage is not available right now');
    const obj = objs?.find((o) => o.name === name);
    if (!obj) throw new ApiError('NOT_UPLOADED', 'the file has not been uploaded yet');

    const size = Number(obj.metadata?.size ?? 0);
    const type = String(obj.metadata?.mimetype ?? '').toLowerCase();
    const max = row.kind === 'photo' ? MAX_PHOTO_BYTES : MAX_VIDEO_BYTES;
    const sameKind = row.kind === 'photo' ? type.startsWith('image/') : type.startsWith('video/');
    if (!size || size > max || !sameKind) {
      await this.db.storage.from(BUCKET).remove([row.storage_path]);
      await this.db.from('case_media').delete().eq('id', row.id);
      throw size > max
        ? new ApiError('TOO_LARGE', `${row.kind} must be at most ${max / 1024 / 1024} MB`)
        : new ApiError('BAD_FILE_TYPE', 'the uploaded file is not a ' + row.kind);
    }

    const { data: ready, error: uErr } = await this.db
      .from('case_media')
      .update({ status: 'ready', ready_at: new Date().toISOString(), size_bytes: size, content_type: type })
      .eq('id', row.id)
      .select('*, team:teams(name)')
      .single<MediaRow>();
    if (uErr) throw ApiError.fromDb(uErr);
    return this.view(ready);
  }

  /** Everything ready on a case, oldest first, with signed view links. reporterOnly = what the reporter sent. */
  async list(caseId: string, reporterOnly = false): Promise<MediaView[]> {
    let q = this.db
      .from('case_media')
      .select('*, team:teams(name)')
      .eq('case_id', caseId)
      .eq('status', 'ready')
      .order('created_at');
    if (reporterOnly) q = q.eq('by_reporter', true);
    const { data, error } = await q.returns<MediaRow[]>();
    if (error) throw ApiError.fromDb(error);
    return this.views(data ?? []);
  }

  /** Case chat: status changes + notes (case_updates) + photos/videos/notes (case_media), oldest first. */
  async chat(caseId: string): Promise<ChatItem[]> {
    const [{ data: c, error: cErr }, { data: ups, error: uErr }, media] = await Promise.all([
      this.db.from('cases').select('id').eq('id', caseId).maybeSingle<{ id: string }>(),
      this.db
        .from('case_updates')
        .select('id, note, created_at, member_id, member:members(name), team:teams(name)')
        .eq('case_id', caseId)
        .order('created_at')
        .limit(500)
        .returns<UpdateRow[]>(),
      this.list(caseId),
    ]);
    if (cErr) throw ApiError.fromDb(cErr);
    if (uErr) throw ApiError.fromDb(uErr);
    if (!c) throw new ApiError('NOT_FOUND', 'case not found');
    return mergeChat(ups ?? [], media);
  }

  /** Mission page (no login): the case chat, read-only, while the link is live. Never throws. */
  async chatForMission(tokenHash: string): Promise<ChatItem[]> {
    try {
      const { data } = await this.db
        .from('case_dispatches')
        .select('case_id')
        .eq('mission_token_hash', tokenHash)
        .is('mission_revoked_at', null)
        .maybeSingle<{ case_id: string }>();
      // a link without login: names stay, internal member ids do not (review 2 Dec, finding 20)
      return data ? (await this.chat(data.case_id)).map((i) => ({ ...i, member_id: null })) : [];
    } catch (err) {
      this.log.warn(`mission chat skipped: ${(err as Error).message.slice(0, 80)}`);
      return [];
    }
  }

  /** LINE server: the case a reporter's chat photo/video belongs to, or 404 if they have no recent case. */
  async caseOfLineUser(lineUserId: string): Promise<string> {
    const { data, error } = await this.db
      .from('cases')
      .select('id, status, closed_at')
      .eq('reporter_line_uid', lineUserId)
      .is('merged_into', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle<{ id: string; status: string; closed_at: string | null }>();
    if (error) throw ApiError.fromDb(error);
    const old = data?.closed_at && Date.now() - Date.parse(data.closed_at) > LINE_CASE_HOURS * 3_600_000;
    if (!data || old) throw new ApiError('NOT_FOUND', 'no open case for this LINE user');
    return data.id;
  }

  /** Mission page (no login): media of the job's case while the link is live. Never throws. */
  async forMission(tokenHash: string): Promise<MediaView[]> {
    try {
      const { data } = await this.db
        .from('case_dispatches')
        .select('case_id')
        .eq('mission_token_hash', tokenHash)
        .is('mission_revoked_at', null)
        .maybeSingle<{ case_id: string }>();
      return data ? await this.list(data.case_id) : [];
    } catch (err) {
      this.log.warn(`mission media skipped: ${(err as Error).message.slice(0, 80)}`);
      return [];
    }
  }

  /** Reporter's tracking link → case id (same rule as track_case: link ends 7 days after close). */
  async caseOfTrackToken(token: string): Promise<string> {
    const { data, error } = await this.db
      .from('cases')
      .select('id, status, closed_at')
      .eq('track_token', token)
      .maybeSingle<{ id: string; status: string; closed_at: string | null }>();
    if (error) throw ApiError.fromDb(error);
    const expired = data?.status === 'done' && data.closed_at && Date.now() - Date.parse(data.closed_at) > 7 * 86_400_000;
    if (!data || expired) throw new ApiError('NOT_FOUND', 'link not found or expired');
    return data.id;
  }

  private async add(caseId: string, memberId: string | null, kind: MediaKind, path: string | null,
    contentType: string | null, size: number | null, note: string | undefined): Promise<MediaRow> {
    const { data, error } = await this.db.rpc('add_case_media', {
      p_case_id: caseId, p_member_id: memberId, p_kind: kind, p_path: path,
      p_content_type: contentType, p_size: size, p_note: note ?? null,
    });
    if (error) throw ApiError.fromDb(error);
    return data as MediaRow;
  }

  private async view(row: MediaRow): Promise<MediaView> {
    return (await this.views([row]))[0];
  }

  private async views(rows: MediaRow[]): Promise<MediaView[]> {
    const paths = rows.map((r) => r.storage_path).filter((p): p is string => Boolean(p));
    const urls = new Map<string, string>();
    if (paths.length) {
      const { data, error } = await this.db.storage.from(BUCKET).createSignedUrls(paths, VIEW_SECONDS);
      if (error) this.log.warn(`view links failed: ${error.message.slice(0, 80)}`);
      for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
    }
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      note: r.note,
      sender: senderLabel(r.by_reporter, r.team?.name ?? null),
      by_reporter: r.by_reporter,
      team_name: r.team?.name ?? null,
      member_id: r.member_id,
      content_type: r.content_type,
      size_bytes: r.size_bytes,
      created_at: r.created_at,
      url: r.storage_path ? urls.get(r.storage_path) ?? null : null,
    }));
  }
}
