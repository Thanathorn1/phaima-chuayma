/**
 * Cameras near a case. Pure functions (no runtime imports) so tests can load this file as is.
 *
 * Distances: default 500 m (a still image from farther away rarely shows the incident), at most 2 km.
 */
export const NEARBY_DEFAULT_M = 500;
export const NEARBY_MAX_M = 2000;
export const NEARBY_LIMIT = 10;

export interface CameraPoint {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
  active: boolean;
  last_ok_at: string | null;
}

export interface NearbyCamera {
  id: string;
  name: string;
  lat: number;
  lng: number;
  distance_m: number;
  /** 0 = north, 90 = east, from the case to the camera */
  bearing_deg: number;
  /** Thai compass label, e.g. ทิศตะวันออกเฉียงเหนือ */
  direction_th: string;
  last_ok_at: string | null;
}

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function bearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const y = Math.sin(rad(lng2 - lng1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lng2 - lng1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const DIRS_TH = [
  'ทิศเหนือ',
  'ทิศตะวันออกเฉียงเหนือ',
  'ทิศตะวันออก',
  'ทิศตะวันออกเฉียงใต้',
  'ทิศใต้',
  'ทิศตะวันตกเฉียงใต้',
  'ทิศตะวันตก',
  'ทิศตะวันตกเฉียงเหนือ',
];

export function directionTh(bearing: number): string {
  return DIRS_TH[Math.round(bearing / 45) % 8];
}

/** Active cameras with a location within radius, nearest first, at most NEARBY_LIMIT. */
export function nearbyCameras(cams: CameraPoint[], lat: number, lng: number, radiusM: number): NearbyCamera[] {
  const r = Math.min(Math.max(radiusM, 1), NEARBY_MAX_M);
  const out: NearbyCamera[] = [];
  for (const c of cams) {
    if (!c.active || c.lat === null || c.lng === null) continue;
    const d = distanceM(lat, lng, c.lat, c.lng);
    if (d > r) continue;
    const b = bearingDeg(lat, lng, c.lat, c.lng);
    out.push({
      id: c.id,
      name: c.name,
      lat: c.lat,
      lng: c.lng,
      distance_m: Math.round(d),
      bearing_deg: Math.round(b),
      direction_th: directionTh(b),
      last_ok_at: c.last_ok_at,
    });
  }
  out.sort((x, y) => x.distance_m - y.distance_m);
  return out.slice(0, NEARBY_LIMIT);
}

/**
 * Who may see the cameras around a case: staff of the centre that owns the case (กอ.ปภ., unit leaders and crew of that
 * centre), or a unit from another centre that is on the case (lead or backup). A case with no centre has no cameras.
 */
export function mayUseCaseCameras(
  m: { command_center_id?: string | null; team_id: string },
  caseCentre: string | null | undefined,
  teamsOnCase: string[],
): boolean {
  if (!caseCentre) return false;
  if (m.command_center_id && m.command_center_id === caseCentre) return true;
  return teamsOnCase.includes(m.team_id);
}
