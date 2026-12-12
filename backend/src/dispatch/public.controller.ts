import { Controller, Get, Param, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../common/api-error.js';
import { limitPublic as limit } from '../common/rate-limit.js';
import { hashMissionToken, TOKEN_RE } from '../integrations/links.js';
import { MediaService } from '../media/media.service.js';
import { RoutingService } from '../routing/routing.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';

type Pos = { lat: number; lng: number; at?: string } | null;

/**
 * No login: the link itself is the key (64 random hex). Read-only.
 * GET /api/track/:token   — reporter's tracking page (R10)
 * GET /api/mission/:token — unit members' mission page (R3.8)
 * Both add road distance + ETA from the unit's live position (or its base) to the victim pin.
 */
@Controller()
export class PublicController {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly routing: RoutingService,
    private readonly media: MediaService,
  ) {}

  @Get('track/:token')
  async track(@Param('token') token: string, @Req() req: Request) {
    limit(req);
    if (!TOKEN_RE.test(token)) throw new ApiError('NOT_FOUND', 'link not found');
    const data = await this.rpc<{ lat: number | null; lng: number | null; units: { position: Pos; base: Pos; status: string }[] }>(
      'track_case', { p_token: token });
    const victim = data.lat !== null && data.lng !== null ? { lat: data.lat, lng: data.lng } : null;
    const units = await Promise.all(
      data.units.map(async (u) => ({
        ...u,
        eta: victim && ['accepted', 'en_route'].includes(u.status) ? await this.eta(u.position ?? u.base, victim) : null,
      })),
    );
    return { ...data, units };
  }

  @Get('mission/:token')
  async mission(@Param('token') token: string, @Req() req: Request) {
    limit(req);
    if (!TOKEN_RE.test(token)) throw new ApiError('NOT_FOUND', 'link not found');
    const data = await this.rpc<{
      ended: boolean;
      case?: { lat: number | null; lng: number | null };
      team?: { base_lat: number | null; base_lng: number | null };
      job?: { position: Pos; status: string };
    }>('mission_info', { p_token_hash: hashMissionToken(token) });
    if (data.ended || !data.case || data.case.lat === null || data.case.lng === null) return data;
    const to = { lat: data.case.lat, lng: data.case.lng };
    const from = data.job?.position ?? (data.team?.base_lat != null && data.team?.base_lng != null
      ? { lat: data.team.base_lat, lng: data.team.base_lng } : null);
    return {
      ...data,
      // photos / videos / notes from the reporter and the units, signed view links (10 min); [] if storage is down
      media: await this.media.forMission(hashMissionToken(token)),
      // the case chat (status + notes + photos/videos), read-only for members without an account
      chat: await this.media.chatForMission(hashMissionToken(token)),
      eta: await this.eta(from, to),
      navigate: {
        google: `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}`,
        longdo: `https://map.longdo.com/?lat=${to.lat}&long=${to.lng}&zoom=17`,
      },
    };
  }

  private async eta(from: Pos, to: { lat: number; lng: number }) {
    if (!from) return null;
    return this.routing.leg({ lat: from.lat, lng: from.lng }, to); // never throws; straight line when routing is down
  }

  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.supabase.admin.rpc(fn, args);
    if (error) throw ApiError.fromDb(error);
    return data as T;
  }
}
