import { Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { limitKey } from '../common/rate-limit.js';
import { CryptoError, decryptField, encryptField, loadKeyring, needsRotation, type Keyring } from '../security/crypto.js';
import { sniffImage } from '../security/image-sniff.js';
import { safeGet, SafeFetchError } from '../security/safe-fetch.js';
import { parseCameraUrl } from '../security/ssrf.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type { Member } from '../types.js';
import { mayUseCaseCameras, nearbyCameras, NEARBY_MAX_M, type CameraPoint, type NearbyCamera } from './nearby.js';

const PUBLIC_COLS = 'id, command_center_id, name, lat, lng, source_host, active, created_at, last_ok_at';
const MAX_PER_CENTER = 20;
const AUDIT_EVERY_MS = 5 * 60_000;

export interface CameraRow {
  id: string;
  command_center_id: string;
  name: string;
  lat: number | null;
  lng: number | null;
  source_host: string;
  active: boolean;
  created_at: string;
  last_ok_at: string | null;
}

/**
 * Per-centre CCTV. Rules (docs/SECURITY.md):
 *  - Only the member's own centre can list / view; only its dispatcher can add / delete. Another centre gets 404, not 403,
 *    so ids can not be probed.
 *  - The camera address is encrypted (AES-GCM, AAD = centre + camera id) and never returned: the API fetches the snapshot.
 *  - Fails closed when the keyring is missing.
 */
@Injectable()
export class CamerasService {
  private readonly log = new Logger(CamerasService.name);
  private readonly lastAudit = new Map<string, number>();

  constructor(private readonly supabase: SupabaseService) {}

  private ring(): Keyring {
    try {
      return loadKeyring();
    } catch {
      throw new ApiError('ENCRYPTION_NOT_CONFIGURED', 'camera storage is not configured');
    }
  }

  private centerOf(m: Member): string {
    if (!m.command_center_id) throw new ApiError('NO_CENTER', 'your account has no command centre');
    return m.command_center_id;
  }

  async list(m: Member): Promise<CameraRow[]> {
    const { data, error } = await this.supabase.admin
      .from('center_cameras')
      .select(PUBLIC_COLS)
      .eq('command_center_id', this.centerOf(m))
      .order('created_at', { ascending: true })
      .returns<CameraRow[]>();
    if (error) throw ApiError.fromDb(error);
    return data ?? [];
  }

  async add(m: Member, dto: { name: string; url: string; lat?: number; lng?: number }): Promise<CameraRow> {
    const centerId = this.centerOf(m);
    if (m.role !== 'dispatcher') throw new ApiError('NOT_DISPATCHER', 'only the command centre dispatcher can add cameras');
    const ring = this.ring();
    let parsed;
    try {
      parsed = parseCameraUrl(dto.url);
    } catch (e) {
      throw new ApiError('VALIDATION', `camera address rejected: ${(e as Error).message}`);
    }
    if ((dto.lat === undefined) !== (dto.lng === undefined)) throw new ApiError('VALIDATION', 'give both lat and lng, or neither');
    const { count, error: cErr } = await this.supabase.admin
      .from('center_cameras')
      .select('id', { count: 'exact', head: true })
      .eq('command_center_id', centerId);
    if (cErr) throw ApiError.fromDb(cErr);
    if ((count ?? 0) >= MAX_PER_CENTER) throw new ApiError('VALIDATION', `at most ${MAX_PER_CENTER} cameras per centre`);

    // The id is chosen here first so it can be part of the AAD.
    const id = crypto.randomUUID();
    const source_enc = encryptField(parsed.url.toString(), `cam:${centerId}:${id}`, ring);
    const { data, error } = await this.supabase.admin
      .from('center_cameras')
      .insert({
        id,
        command_center_id: centerId,
        name: dto.name.trim(),
        lat: dto.lat ?? null,
        lng: dto.lng ?? null,
        source_enc,
        source_host: parsed.display,
        created_by: m.id,
      })
      .select(PUBLIC_COLS)
      .single<CameraRow>();
    if (error) throw ApiError.fromDb(error);
    await this.audit('camera_add', m, id);
    return data;
  }

  async remove(m: Member, id: string): Promise<{ ok: true }> {
    const centerId = this.centerOf(m);
    if (m.role !== 'dispatcher') throw new ApiError('NOT_DISPATCHER', 'only the command centre dispatcher can delete cameras');
    const { data, error } = await this.supabase.admin
      .from('center_cameras')
      .delete()
      .eq('id', id)
      .eq('command_center_id', centerId)
      .select('id');
    if (error) throw ApiError.fromDb(error);
    if (!data?.length) throw new ApiError('NOT_FOUND', 'camera not found');
    await this.audit('camera_delete', m, id);
    return { ok: true };
  }

  /** One still image of a camera of the caller's own centre. */
  async snapshot(m: Member, id: string): Promise<{ body: Buffer; contentType: string }> {
    return this.fetchImage(m, this.centerOf(m), id, null);
  }

  /** GET /api/cases/:id/nearby-cameras: the case centre's cameras around the pin, nearest first. */
  async nearCase(m: Member, caseId: string, radiusM: number): Promise<NearbyCamera[]> {
    const c = await this.caseForCameras(m, caseId);
    const { data, error } = await this.supabase.admin
      .from('center_cameras')
      .select('id, name, lat, lng, active, last_ok_at')
      .eq('command_center_id', c.centerId)
      .eq('active', true)
      .not('lat', 'is', null)
      .returns<CameraPoint[]>();
    if (error) throw ApiError.fromDb(error);
    return nearbyCameras(data ?? [], c.lat, c.lng, radiusM);
  }

  /** Snapshot opened from a case: only a camera of the case's centre within NEARBY_MAX_M of the pin. */
  async caseSnapshot(m: Member, caseId: string, cameraId: string): Promise<{ body: Buffer; contentType: string }> {
    const c = await this.caseForCameras(m, caseId);
    const { data, error } = await this.supabase.admin
      .from('center_cameras')
      .select('id, name, lat, lng, active, last_ok_at')
      .eq('id', cameraId)
      .eq('command_center_id', c.centerId)
      .maybeSingle<CameraPoint>();
    if (error) throw ApiError.fromDb(error);
    if (!data || !nearbyCameras([{ ...data, active: true }], c.lat, c.lng, NEARBY_MAX_M).length) {
      throw new ApiError('NOT_FOUND', 'camera not found');
    }
    return this.fetchImage(m, c.centerId, cameraId, caseId);
  }

  /** 404 for a case the caller may not use (same answer as a missing case, so ids are not confirmed). */
  private async caseForCameras(m: Member, caseId: string): Promise<{ centerId: string; lat: number; lng: number }> {
    const { data, error } = await this.supabase.admin
      .from('cases')
      .select('command_center_id, lat, lng, case_units(team_id)')
      .eq('id', caseId)
      .maybeSingle<{ command_center_id: string | null; lat: number | null; lng: number | null; case_units: { team_id: string }[] | null }>();
    if (error) throw ApiError.fromDb(error);
    const teams = (data?.case_units ?? []).map((u) => u.team_id);
    if (!data || !mayUseCaseCameras(m, data.command_center_id, teams)) throw new ApiError('NOT_FOUND', 'case not found');
    if (data.lat === null || data.lng === null) throw new ApiError('NO_LOCATION', 'this case has no location');
    return { centerId: data.command_center_id as string, lat: data.lat, lng: data.lng };
  }

  /** The address is decrypted in memory for this call only. */
  private async fetchImage(m: Member, centerId: string, id: string, caseId: string | null): Promise<{ body: Buffer; contentType: string }> {
    limitKey(`cam:${m.id}`, 30);
    const ring = this.ring();
    const { data, error } = await this.supabase.admin
      .from('center_cameras')
      .select('id, source_enc, active')
      .eq('id', id)
      .eq('command_center_id', centerId)
      .maybeSingle<{ id: string; source_enc: string; active: boolean }>();
    if (error) throw ApiError.fromDb(error);
    if (!data) throw new ApiError('NOT_FOUND', 'camera not found');
    if (!data.active) throw new ApiError('CAMERA_UNAVAILABLE', 'camera is switched off');

    let url: URL;
    try {
      url = new URL(decryptField(data.source_enc, `cam:${centerId}:${id}`, ring));
      parseCameraUrl(url.toString()); // re-check at use time: rules may have tightened since it was stored
    } catch (e) {
      this.log.warn(`camera ${id} address could not be opened (${e instanceof CryptoError ? e.code : 'invalid'})`);
      throw new ApiError('CAMERA_UNAVAILABLE', 'camera is not available');
    }

    let image: { body: Buffer; contentType: string };
    try {
      const res = await safeGet(url);
      const type = sniffImage(res.body);
      if (res.status !== 200 || !type) throw new SafeFetchError('bad_status');
      image = { body: res.body, contentType: type };
    } catch (e) {
      // log the reason only: never the address, which can hold a token
      this.log.warn(`camera ${id} snapshot failed (${e instanceof SafeFetchError ? e.reason : 'error'})`);
      throw new ApiError('CAMERA_UNAVAILABLE', 'camera is not available');
    }

    await this.supabase.admin.from('center_cameras').update({ last_ok_at: new Date().toISOString() }).eq('id', id);
    if (needsRotation(data.source_enc, ring)) {
      const fresh = encryptField(url.toString(), `cam:${centerId}:${id}`, ring);
      await this.supabase.admin.from('center_cameras').update({ source_enc: fresh }).eq('id', id);
    }
    const key = `${m.id}:${id}`;
    if (Date.now() - (this.lastAudit.get(key) ?? 0) > AUDIT_EVERY_MS) {
      if (this.lastAudit.size > 2000) this.lastAudit.clear();
      this.lastAudit.set(key, Date.now());
      await this.audit('camera_view', m, id, caseId);
    }
    return image;
  }

  private async audit(action: string, m: Member, cameraId: string, caseId: string | null = null): Promise<void> {
    const { error } = await this.supabase.admin
      .from('audit_log')
      .insert({ action, actor_id: m.id, case_id: caseId, details: { camera_id: cameraId, command_center_id: m.command_center_id } });
    if (error) this.log.warn(`audit ${action} failed`);
  }
}
