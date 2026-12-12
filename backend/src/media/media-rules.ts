/**
 * Photo / video / note rules for case media (21 Nov). Pure, no imports, so `node --test` runs it directly.
 * The SQL function add_case_media() checks who may add and the per-case limits; this file checks the file itself.
 */

export type MediaKind = 'photo' | 'video' | 'note';

export const BUCKET = 'case-media';
export const MB = 1024 * 1024;
/** A phone photo resized to 1600 px is ~0.3–0.5 MB; 10 MB still lets a full-size photo through. */
export const MAX_PHOTO_BYTES = 10 * MB;
/** ~30 s at 720p. Bigger does not upload on a weak mobile signal in a flood, and fills the free storage. */
export const MAX_VIDEO_BYTES = 25 * MB;
export const MAX_NOTE = 1000;
/** Upload links live 2 h (Supabase default); view links 10 min. */
export const VIEW_SECONDS = 600;

const TYPES: Record<string, { kind: 'photo' | 'video'; ext: string }> = {
  'image/jpeg': { kind: 'photo', ext: 'jpg' },
  'image/png': { kind: 'photo', ext: 'png' },
  'image/webp': { kind: 'photo', ext: 'webp' },
  'image/heic': { kind: 'photo', ext: 'heic' },
  'image/heif': { kind: 'photo', ext: 'heif' },
  'video/mp4': { kind: 'video', ext: 'mp4' },
  'video/quicktime': { kind: 'video', ext: 'mov' },
  'video/webm': { kind: 'video', ext: 'webm' },
  'video/3gpp': { kind: 'video', ext: '3gp' },
};
export const ALLOWED_TYPES = Object.keys(TYPES);

export type FileCheck =
  | { ok: true; ext: string; maxBytes: number }
  | { ok: false; code: 'BAD_FILE_TYPE' | 'TOO_LARGE' | 'VALIDATION'; message: string };

/** Content type must match the kind; the declared size must fit the kind's limit. */
export function checkFile(kind: MediaKind, contentType: string | undefined, sizeBytes: number | undefined): FileCheck {
  if (kind === 'note') return { ok: false, code: 'VALIDATION', message: 'a note has no file' };
  const t = TYPES[(contentType ?? '').toLowerCase().split(';')[0].trim()];
  if (!t || t.kind !== kind) {
    return { ok: false, code: 'BAD_FILE_TYPE', message: `${kind} must be one of ${ALLOWED_TYPES.filter((x) => TYPES[x].kind === kind).join(', ')}` };
  }
  const maxBytes = kind === 'photo' ? MAX_PHOTO_BYTES : MAX_VIDEO_BYTES;
  if (!Number.isInteger(sizeBytes) || (sizeBytes as number) < 1) {
    return { ok: false, code: 'VALIDATION', message: 'size_bytes is required' };
  }
  if ((sizeBytes as number) > maxBytes) {
    return { ok: false, code: 'TOO_LARGE', message: `${kind} must be at most ${maxBytes / MB} MB` };
  }
  return { ok: true, ext: t.ext, maxBytes };
}

/** `<case id>/<random id>.<ext>`: no user text in the path. */
export function storagePath(caseId: string, fileId: string, ext: string): string {
  return `${caseId}/${fileId}.${ext}`;
}

/** Thai label for who sent it (no name or phone of the reporter). */
export function senderLabel(byReporter: boolean, teamName: string | null): string {
  if (byReporter) return 'ผู้แจ้ง';
  return teamName ? `หน่วย ${teamName}` : 'เจ้าหน้าที่';
}
