import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { parseLongdoPlace, type PlaceParts } from './longdo-address.js';

const LONGDO_ADDRESS_URL = 'https://api.longdo.com/map/services/address';
const TIMEOUT_MS = 3000;

/**
 * Address from coordinates via Longdo Map (team decision 19 Nov). Used for cases that arrive without an address,
 * and for the readable case code (province / district / subdistrict / landmark).
 * Never throws and never waits more than ~3 s: a missing address must not stop a case from being created.
 * The key is limited to the team's domains, so we send that domain as Referer.
 */
@Injectable()
export class GeocodeService {
  private readonly log = new Logger(GeocodeService.name);
  private readonly key: string;
  private readonly referer: string;

  constructor(config: ConfigService) {
    this.key = config.get<string>('LONGDO_API_KEY') ?? '';
    this.referer = config.get<string>('LONGDO_REFERER') || 'https://phaima-api.vercel.app';
  }

  async reverse(lat: number | null | undefined, lng: number | null | undefined): Promise<string | null> {
    return (await this.lookup(lat, lng))?.address ?? null;
  }

  async lookup(
    lat: number | null | undefined,
    lng: number | null | undefined,
  ): Promise<{ address: string | null; parts: PlaceParts | null } | null> {
    if (!this.key || typeof lat !== 'number' || typeof lng !== 'number') return null;
    const url = new URL(LONGDO_ADDRESS_URL);
    url.searchParams.set('lat', String(lat));
    url.searchParams.set('lon', String(lng));
    url.searchParams.set('noelevation', '1');
    url.searchParams.set('key', this.key);
    try {
      const res = await fetch(url, { headers: { Referer: this.referer }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) {
        this.log.warn(`Longdo address returned ${res.status}`);
        return null;
      }
      const place = parseLongdoPlace(await res.text());
      if (!place) this.log.warn('Longdo address: no usable address (key error or empty reply)');
      return place;
    } catch (err) {
      // Do not log the URL: it carries the key.
      this.log.warn(`Longdo address failed (${(err as Error).name})`);
      return null;
    }
  }
}
