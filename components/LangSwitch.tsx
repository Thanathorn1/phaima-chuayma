"use client";
// TH/EN switch for every dashboard page (mounted once in app/layout.tsx). Pages open in Thai; English only after the
// person taps EN (kept on this device, same key + ?lang= as the LINE pages). In English the Thai text on screen is
// swapped from lib/i18n/en.ts as React renders it, so the pages themselves stay written in Thai.
import { useEffect, useLayoutEffect, useState } from "react";
import { LANG_KEY, hasThai, toEnglish, type Lang } from "@/lib/i18n/translate";

const ATTRS = ["placeholder", "aria-label", "title", "alt"] as const;
const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "CODE", "PRE"]);

/** Thai that React (or Leaflet) wrote, and the English we put in its place, so we can tell our writes from theirs */
const textTh = new WeakMap<Text, string>();
const textEn = new WeakMap<Text, string>();
const attrTh = new WeakMap<Element, Map<string, { th: string; en: string }>>();
const touched = new Set<Text | Element>();

const skipped = (el: Element | null) => {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.getAttribute("translate") === "no" || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
};

function doText(t: Text) {
  const v = t.nodeValue ?? "";
  if (textEn.get(t) === v || !hasThai(v) || skipped(t.parentElement)) return;
  const en = toEnglish(v);
  if (en === v) return;
  textTh.set(t, v);
  textEn.set(t, en);
  touched.add(t);
  t.nodeValue = en;
}

function doAttrs(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v || !hasThai(v)) continue;
    const seen = attrTh.get(el)?.get(a);
    if (seen && seen.en === v) continue;
    const en = toEnglish(v);
    if (en === v) continue;
    let m = attrTh.get(el);
    if (!m) attrTh.set(el, (m = new Map()));
    m.set(a, { th: v, en });
    touched.add(el);
    el.setAttribute(a, en);
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return doText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (skipped(el)) return;
  doAttrs(el);
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) doText(n as Text);
    else doAttrs(n as Element);
  }
}

/** put the Thai back wherever the English we wrote is still on screen */
function restore() {
  for (const n of touched) {
    if (n instanceof Text) {
      if (textEn.get(n) === n.nodeValue) n.nodeValue = textTh.get(n) ?? n.nodeValue;
      textEn.delete(n);
    } else {
      for (const [a, { th, en }] of attrTh.get(n) ?? []) if (n.getAttribute(a) === en) n.setAttribute(a, th);
      attrTh.delete(n);
    }
  }
  touched.clear();
}

let titleTh = "";
let observer: MutationObserver | null = null;
const native = typeof window !== "undefined" ? { alert: window.alert, confirm: window.confirm, prompt: window.prompt } : null;

function start() {
  if (observer) return;
  titleTh = document.title;
  document.title = toEnglish(document.title);
  walk(document.body);
  observer = new MutationObserver((list) => {
    // forget nodes that left the page
    if (touched.size > 4000) for (const n of touched) if (!n.isConnected) touched.delete(n);
    for (const m of list) {
      if (m.type === "characterData") doText(m.target as Text);
      else if (m.type === "attributes") doAttrs(m.target as Element);
      else m.addedNodes.forEach(walk);
    }
    if (hasThai(document.title)) {
      titleTh = document.title;
      document.title = toEnglish(document.title);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  observer.observe(document.head, { subtree: true, childList: true, characterData: true });
  // window.alert / confirm / prompt messages written in Thai in the code
  window.alert = (msg?: unknown) => native!.alert.call(window, typeof msg === "string" ? toEnglish(msg) : msg);
  window.confirm = (msg?: string) => native!.confirm.call(window, msg ? toEnglish(msg) : msg);
  window.prompt = (msg?: string, d?: string) => native!.prompt.call(window, msg ? toEnglish(msg) : msg, d);
}

function stop() {
  observer?.disconnect();
  observer = null;
  restore();
  if (titleTh) document.title = titleTh;
  if (native) Object.assign(window, native);
}

function pick(): Lang {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "en" || q === "th") return q;
  try {
    const s = localStorage.getItem(LANG_KEY);
    if (s === "en" || s === "th") return s;
  } catch {}
  return "th";
}

export function LangSwitch() {
  const [lang, setLang] = useState<Lang>("th");

  // read the saved choice before paint, so English pages do not flash Thai
  useLayoutEffect(() => setLang(pick()), []);

  useLayoutEffect(() => {
    document.documentElement.lang = lang;
    if (lang === "en") start();
    else stop();
  }, [lang]);

  useEffect(() => () => stop(), []);

  const flip = () => {
    const next: Lang = lang === "en" ? "th" : "en";
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {}
    setLang(next);
  };

  return (
    <button
      type="button"
      className="lang-switch"
      translate="no"
      lang={lang === "en" ? "th" : "en"}
      onClick={flip}
      aria-label={lang === "en" ? "เปลี่ยนเป็นภาษาไทย" : "Switch to English"}
    >
      {lang === "en" ? "ไทย" : "EN"}
    </button>
  );
}
