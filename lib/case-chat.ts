"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { checkPick, fitSize, type ChatItem } from "./chat-core";

/**
 * Case chat for the กอ.ปภ. (/command) and the units (/unit). Backend: FRONTEND_GUIDE.md §8d (Aum 21 Nov).
 * Files go straight from the phone to the private Storage bucket with a signed upload link (Vercel takes at most
 * ~4.5 MB per request), then …/done marks them ready. Only short-lived signed view links come back.
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export class ChatError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
  }
}

async function token(): Promise<string> {
  const { data } = await createClient().auth.getSession();
  return data.session?.access_token ?? "";
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        Authorization: `Bearer ${await token()}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ChatError("NETWORK", "network error", 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ChatError(json.code ?? (res.status === 401 ? "UNAUTHORIZED" : "ERROR"), json.error ?? "", res.status);
  return json as T;
}

interface StartReply {
  media: { id: string };
  upload?: { method: "PUT"; url: string; headers: Record<string, string> };
}

/** PUT with progress (fetch has no upload progress). */
function put(url: string, headers: Record<string, string>, body: Blob, onProgress: (p: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new ChatError("UPLOAD", `upload ${x.status}`, x.status)));
    x.onerror = () => reject(new ChatError("UPLOAD", "upload failed", 0));
    x.send(body);
  });
}

/** Long side 1600 px, JPEG 0.8. Drops EXIF (incl. GPS) because the canvas only keeps pixels. Falls back to the file. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const { w, h } = fitSize(bmp.width, bmp.height);
    if (!w) return file;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
    return out && out.size < file.size ? out : file;
  } catch {
    return file; // HEIC on browsers that cannot decode it: send as is (backend still checks the size)
  }
}

export const chatApi = {
  list: (caseId: string) => call<ChatItem[]>("GET", `/cases/${caseId}/chat`),
  note: (caseId: string, note: string) => call<StartReply>("POST", `/cases/${caseId}/media`, { kind: "note", note }),
  /** photo or video + optional caption. Resolves when the file is in storage and marked ready. */
  async file(caseId: string, file: File, caption: string, onProgress: (p: number) => void): Promise<void> {
    const pick = checkPick(file.type, file.size, file.name);
    if (!pick.ok) throw new ChatError("BAD_FILE_TYPE", pick.error, 0);
    const blob = pick.kind === "photo" ? await shrinkPhoto(file) : file;
    const type = pick.kind === "photo" && blob !== file ? "image/jpeg" : pick.type;
    const start = await call<StartReply>("POST", `/cases/${caseId}/media`, {
      kind: pick.kind,
      content_type: type,
      size_bytes: blob.size,
      ...(caption.trim() && { note: caption.trim() }),
    });
    if (!start.upload) throw new ChatError("UPLOAD", "no upload link", 0);
    await put(start.upload.url, start.upload.headers, blob, onProgress);
    await call("POST", `/media/${start.media.id}/done`);
  },
};

/** The chat of one case: loads, follows Realtime (case_updates + case_media), and polls every 30 s as a fallback. */
export function useCaseChat(caseId: string | null) {
  // keyed by case id, so switching case shows "loading" without resetting state inside an effect
  const [data, setData] = useState<{ caseId: string; items: ChatItem[]; error: string } | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const supabase = useMemo(() => createClient(), []);
  const req = useRef(0);

  const load = useCallback(async () => {
    if (!caseId) return;
    const my = ++req.current;
    try {
      const list = await chatApi.list(caseId);
      if (my === req.current) setData({ caseId, items: list, error: "" });
    } catch (e) {
      const code = e instanceof ChatError ? e.code : "ERROR";
      if (my === req.current) setData((d) => ({ caseId, items: d?.caseId === caseId ? d.items : [], error: code }));
    }
  }, [caseId]);

  const current = data?.caseId === caseId ? data : null;
  const items = current?.items ?? [];
  const error = current?.error ?? "";
  const loading = !current;

  useEffect(() => {
    let alive = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user || !alive) return;
      const { data: m } = await supabase.from("members").select("id").eq("auth_user_id", data.user.id).maybeSingle();
      if (alive) setMe((m as { id: string } | null)?.id ?? null);
    });
    return () => {
      alive = false;
    };
  }, [supabase]);

  useEffect(() => {
    if (!caseId) return;
    const first = setTimeout(() => void load(), 0);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void load(), 300);
    };
    const channel = supabase
      .channel(`case-chat-${caseId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "case_media", filter: `case_id=eq.${caseId}` }, soon)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "case_updates", filter: `case_id=eq.${caseId}` }, soon)
      .subscribe();
    const poll = setInterval(() => !document.hidden && void load(), 30_000);
    return () => {
      clearTimeout(first);
      clearTimeout(timer);
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [caseId, load, supabase]);

  return { items, loading, error, me, reload: load };
}
