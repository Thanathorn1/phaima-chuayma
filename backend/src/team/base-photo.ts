/**
 * Photo of a unit's base (Film 21 Nov). Pure rules, so `node --test` runs them directly.
 * Files go to the private case-media bucket under team-<team id>/<random>.<ext>; the API signs short-lived links.
 */

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

export function basePhotoFolder(teamId: string): string {
  return `team-${teamId}`;
}

export function basePhotoPath(teamId: string, fileId: string, ext: string): string {
  return `${basePhotoFolder(teamId)}/${fileId}.${ext}`;
}

/** A path the client sends back on "done" must be one we could have made for this team (no other team, no ../). */
export function isOwnBasePhotoPath(teamId: string, path: unknown): path is string {
  if (typeof path !== 'string') return false;
  return new RegExp(`^team-${teamId}/${UUID}\\.(jpg|png|webp|heic|heif)$`).test(path);
}
