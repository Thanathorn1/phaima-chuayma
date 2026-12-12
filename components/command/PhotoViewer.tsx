"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import "./panels.css";

/** Full-screen photo. Closes on the X, a tap on the dark area, or Esc. */
export function PhotoViewer({ src, alt, caption, onClose }: { src: string; alt: string; caption?: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="pv" role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}>
      <button ref={closeRef} type="button" className="pv-x" onClick={onClose} aria-label="ปิดรูป"><X size={24} aria-hidden /></button>
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link or inline mock, not an optimisable asset */}
      <img src={src} alt={alt} onClick={(e) => e.stopPropagation()} />
      {caption && <p>{caption}</p>}
    </div>
  );
}
