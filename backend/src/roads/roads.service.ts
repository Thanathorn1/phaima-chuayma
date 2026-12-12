import { Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { nearbyRoadEvents, type RoadEvent } from './road-data.js';

const TIMEOUT_MS = 5000;
const CACHE_MS = 10 * 60 * 1000; // at most 10 minutes
const EVENT_FEED_URL = 'https://event.longdo.com/feed/json';

/**
 * Road events near a case (leader-tools R4). Public feed (no key), fetched at most once per 10 minutes per Vercel
 * instance and filtered here. Road cameras were removed 21 Nov; photos/videos come from the team (`media/`).
 */
@Injectable()
export class RoadsService {
  private readonly log = new Logger(RoadsService.name);
  /** Only successful replies are cached, so a provider outage is retried next time. */
  private readonly cache = new Map<string, { at: number; data: unknown }>();

  constructor(private readonly supabase: SupabaseService) {}

  /** GET /api/cases/:id/road-events — public Longdo Traffic feed, within radius, newest first. */
  async roadEvents(caseId: string, radiusKm: number): Promise<RoadEvent[]> {
    const { lat, lng } = await this.casePoint(caseId);
    const raw = await this.fetchCached('events', EVENT_FEED_URL, 'ROAD_EVENTS_UNAVAILABLE', 'Longdo event feed');
    return nearbyRoadEvents(raw, lat, lng, radiusKm);
  }

  private async casePoint(caseId: string): Promise<{ lat: number; lng: number }> {
    const { data, error } = await this.supabase.admin
      .from('cases')
      .select('lat, lng')
      .eq('id', caseId)
      .maybeSingle<{ lat: number | null; lng: number | null }>();
    if (error) throw ApiError.fromDb(error);
    if (!data) throw new ApiError('NOT_FOUND', 'case not found');
    if (data.lat === null || data.lng === null) throw new ApiError('NO_LOCATION', 'this case has no location');
    return { lat: data.lat, lng: data.lng };
  }

  private async fetchCached(cacheKey: string, url: string, failCode: string, what: string): Promise<unknown> {
    const hit = this.cache.get(cacheKey);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: unknown = JSON.parse(await res.text());
      this.cache.set(cacheKey, { at: Date.now(), data });
      return data;
    } catch (err) {
      this.log.warn(`${what} failed (${(err as Error).name}: ${(err as Error).message.slice(0, 80)})`);
      throw new ApiError(failCode, `${what} is not available right now`);
    }
  }
}
