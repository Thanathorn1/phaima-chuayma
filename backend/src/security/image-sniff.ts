/** Cheap content check: the reply must really be a JPEG or PNG, whatever the Content-Type header says. */
export function sniffImage(body: Buffer): 'image/jpeg' | 'image/png' | null {
  if (body.length > 4 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) return 'image/jpeg';
  if (body.length > 8 && body.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}
