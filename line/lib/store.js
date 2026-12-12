// Calls to Aum's backend for the chat intake (spec: .kiro/specs/line-chat-intake). All behind x-intake-key.

const env = (k) => process.env[k] ?? '';

async function call(method, path, body) {
  const res = await fetch(`${env('API_URL')}${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-intake-key': env('INTAKE_API_KEY') },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(12000),
  });
  if (res.status === 404 && method === 'GET') return null;
  if (!res.ok) throw new Error(`${method} ${path.split('/').slice(0, 4).join('/')} ${res.status}`); // no user id or text in logs
  return res.status === 204 ? null : res.json().catch(() => null);
}

const draftPath = (uid) => `/line/drafts/${encodeURIComponent(uid)}`;

export const store = {
  getDraft: (uid) => call('GET', draftPath(uid)),
  putDraft: (uid, draft) => {
    const { updated_at: _u, ...rest } = draft;
    return call('PUT', draftPath(uid), rest);
  },
  createCase: (body) => call('POST', '/cases', body),
  followup: (caseId, body) => call('POST', `/cases/${encodeURIComponent(caseId)}/followups`, body),
  /** {code, status, closed, track_url} of the user's newest case, or null (none, or its link expired) */
  latestCase: (uid) => call('GET', `/line/latest-case/${encodeURIComponent(uid)}`),
};
