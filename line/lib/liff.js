// LIFF sign-in: check a LINE ID token with LINE and return the LINE user id (`sub`).
// The LINE Login channel that owns the LIFF app sits in the same provider as the Messaging API channel,
// so `sub` is the same user id the bot sees in webhooks and can push to.
const VERIFY_URL = 'https://api.line.me/oauth2/v2.1/verify';

/** Returns the LINE user id, or null if LINE says the token is invalid, expired or for another channel. */
export async function verifyIdToken(idToken, channelId) {
  if (typeof idToken !== 'string' || !idToken || idToken.length > 4096 || !channelId) return null;
  let res;
  try {
    res = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ id_token: idToken, client_id: String(channelId) }).toString(),
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.error('id token verify unreachable', err.message);
    return null;
  }
  if (!res.ok) return null;
  const p = await res.json().catch(() => ({}));
  // LINE already checks aud against client_id; check again so a misconfigured env can never accept another app's token.
  if (String(p.aud) !== String(channelId) || typeof p.sub !== 'string' || !/^U[0-9a-f]{32}$/.test(p.sub)) return null;
  return p.sub;
}
