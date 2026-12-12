import { Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { GeocodeService } from '../integrations/geocode.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { BeaconDecodeError, decodeBeacon, hexToBytes } from './beacon-codec.js';
import type { SyncBeaconsDto } from './beacons.dto.js';

/** Beacon clocks drift and relays carry packets for a while; outside this window we reject. */
const MAX_FUTURE_S = 10 * 60;
const MAX_AGE_S = 14 * 24 * 3600;

export interface SyncResult {
  accepted: number;
  duplicates: number;
  cases_created: number;
  cases_updated: number;
  rejected: { index: number; reason: string }[];
}

@Injectable()
export class BeaconsService {
  private readonly log = new Logger(BeaconsService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly geocode: GeocodeService,
  ) {}

  async sync(dto: SyncBeaconsDto, nowMs = Date.now()): Promise<SyncResult> {
    const now = Math.floor(nowMs / 1000);
    const rejected: SyncResult['rejected'] = [];
    const rows: Record<string, unknown>[] = [];

    dto.reports.forEach((r, index) => {
      try {
        const p = decodeBeacon(hexToBytes(r.payload));
        if (p.timestamp > now + MAX_FUTURE_S) throw new BeaconDecodeError('timestamp is in the future');
        if (p.timestamp < now - MAX_AGE_S) throw new BeaconDecodeError('timestamp is older than 14 days');
        rows.push({
          beacon_user_id: p.userId,
          status_code: p.status,
          battery: p.battery,
          lat: p.lat,
          lng: p.lng,
          observed_at: new Date(p.timestamp * 1000).toISOString(),
          seen_at: r.seen_at,
          rssi: r.rssi ?? null,
          raw_payload: r.payload.toLowerCase(),
        });
      } catch (err) {
        if (!(err instanceof BeaconDecodeError)) throw err;
        rejected.push({ index, reason: err.message });
      }
    });

    if (rows.length === 0) {
      return { accepted: 0, duplicates: 0, cases_created: 0, cases_updated: 0, rejected };
    }

    const { data, error } = await this.supabase.admin.rpc('ingest_beacon_reports', {
      p_relay_id: dto.relay_id,
      p_reports: rows,
    });
    if (error) throw ApiError.fromDb(error);
    const result = data as Omit<SyncResult, 'rejected'>;
    if (result.cases_created > 0) {
      await this.fillAddresses([...new Set(rows.map((r) => r.beacon_user_id as string))]);
    }
    return { ...result, rejected };
  }

  /**
   * New SOS cases have only coordinates: add an address from Longdo and a readable case code.
   * Best effort; the sync result never depends on it.
   */
  private async fillAddresses(beaconUserIds: string[]): Promise<void> {
    const db = this.supabase.admin;
    const { data, error } = await db
      .from('cases')
      .select('id, lat, lng, address')
      .in('beacon_user_id', beaconUserIds)
      .neq('status', 'done')
      .is('code', null)
      .not('lat', 'is', null)
      .limit(20);
    if (error) {
      this.log.error(`beacon address lookup query failed: ${error.message}`);
      return;
    }
    await Promise.all(
      (data as { id: string; lat: number; lng: number; address: string | null }[]).map(async (c) => {
        const place = await this.geocode.lookup(c.lat, c.lng);
        if (place?.address && !c.address) {
          const upd = await db.from('cases').update({ address: place.address }).eq('id', c.id).is('address', null);
          if (upd.error) this.log.error(`beacon address update failed for case ${c.id}: ${upd.error.message}`);
        }
        const code = await db.rpc('assign_case_code', {
          p_case_id: c.id,
          p_province: place?.parts?.province ?? null,
          p_landmark: place?.parts?.landmark ?? null,
          p_district: place?.parts?.district ?? null,
          p_subdistrict: place?.parts?.subdistrict ?? null,
        });
        if (code.error) this.log.error(`beacon case code failed for case ${c.id}: ${code.error.message}`);
      }),
    );
  }
}
