import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiError } from '../common/api-error.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type { Team } from '../types.js';
import { byFastest, cacheKey, type Leg, parseRoute, type Point, routeUrl, straightKm, straightLeg } from './route-data.js';

const TIMEOUT_MS = 4000;
const CACHE_MS = 10 * 60 * 1000; // traffic changes; do not keep a route longer than 10 minutes
const CACHE_MAX = 500;
/** Road-route only the teams nearest in a straight line (Longdo quota, and a far team is never fastest). */
const ROUTE_CANDIDATES = 6;

export type TeamEta = Leg & {
  team: Pick<Team, 'id' | 'name' | 'capabilities' | 'status'>;
  straight_km: number;
  missing: string[];
};

/**
 * Road distance + travel time from teams to a point, fastest first (Longdo Route, mode=t uses live traffic).
 * Never throws for routing problems: a team without a route gets the straight-line distance, marked 'straight'.
 * Note: the route does not know about flooded roads unless Longdo does; the dashboard should say so.
 */
@Injectable()
export class RoutingService {
  private readonly log = new Logger(RoutingService.name);
  private readonly key: string;
  private readonly referer: string;
  private readonly cache = new Map<string, { at: number; leg: Leg }>();

  constructor(
    config: ConfigService,
    private readonly supabase: SupabaseService,
  ) {
    this.key = config.get<string>('LONGDO_API_KEY') ?? '';
    this.referer = config.get<string>('LONGDO_REFERER') || 'https://phaima-api.vercel.app';
  }

  /** One leg by road; straight line if Longdo is not configured, slow or fails. */
  async leg(from: Point, to: Point): Promise<Leg> {
    if (!this.key) return straightLeg(from, to);
    const k = cacheKey(from, to);
    const hit = this.cache.get(k);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.leg;
    try {
      const res = await fetch(routeUrl(from, to, this.key), {
        headers: { Referer: this.referer, Accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const leg = res.ok ? parseRoute(await res.text()) : null;
      if (!leg) {
        this.log.warn(`Longdo route: no usable route (HTTP ${res.status})`);
        return straightLeg(from, to);
      }
      if (this.cache.size >= CACHE_MAX) this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(k, { at: Date.now(), leg });
      return leg;
    } catch (err) {
      // never log the URL: it carries the key
      this.log.warn(`Longdo route failed (${(err as Error).name})`);
      return straightLeg(from, to);
    }
  }

  /**
   * Teams that can go, fastest first by road. `needs` = capabilities the job needs (missing ones are listed,
   * the team is still shown: the leader decides). `onlyAvailable` drops busy/offline teams.
   */
  async rankTeams(
    to: Point,
    opts: { needs?: string[]; onlyAvailable?: boolean; excludeTeamIds?: string[]; limit?: number } = {},
  ): Promise<TeamEta[]> {
    const { data, error } = await this.supabase.admin
      .from('teams')
      .select('id, name, capabilities, status, lat, lng')
      .neq('kind', 'command') // the กอ.ปภ. centre is not a unit to send
      .not('lat', 'is', null)
      .not('lng', 'is', null)
      .returns<(Pick<Team, 'id' | 'name' | 'capabilities' | 'status'> & { lat: number; lng: number })[]>();
    if (error) throw ApiError.fromDb(error);

    const needs = (opts.needs ?? []).filter((n) => n !== 'other');
    const exclude = new Set(opts.excludeTeamIds ?? []);
    const nearest = data
      .filter((t) => !exclude.has(t.id) && (!opts.onlyAvailable || t.status === 'available'))
      .map((t) => ({ t, km: straightKm({ lat: t.lat, lng: t.lng }, to) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, ROUTE_CANDIDATES);

    const ranked = await Promise.all(
      nearest.map(async ({ t, km }) => ({
        ...(await this.leg({ lat: t.lat, lng: t.lng }, to)),
        team: { id: t.id, name: t.name, capabilities: t.capabilities, status: t.status },
        straight_km: Math.round(km * 10) / 10,
        missing: needs.filter((n) => !t.capabilities.includes(n)),
      })),
    );
    return ranked.sort(byFastest).slice(0, opts.limit ?? ROUTE_CANDIDATES);
  }
}
