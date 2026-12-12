import type * as Leaflet from "leaflet";

/** What the open card is about: a case, a unit, or the command centre. */
export type PinRef = { kind: "case" | "unit" | "hq"; id: string };
export type PinContent = { at: [number, number]; html: string };

/**
 * One detail card on a map (lib/pin-details.ts builds the HTML).
 * - Not bound to a marker: the maps clear and redraw all pins on every refresh, which would close a bound popup.
 *   refresh() puts fresh content in the open card instead, and closes it if its case / unit is gone.
 * - Closes on a tap anywhere outside it (map, side panel, header), on Escape, and on its close button.
 *   A tap on another pin opens that pin's card instead.
 */
export function createPinPopup(L: typeof Leaflet, map: Leaflet.Map) {
  let cur: { ref: PinRef; popup: Leaflet.Popup } | null = null;

  const onDown = (e: PointerEvent) => {
    if (!cur) return;
    const t = e.target as Element | null;
    const el = cur.popup.getElement();
    // the card itself, another pin (opens its own card), and the map's buttons (zoom, my location) keep it open
    if (t && (el?.contains(t) || t.closest(".leaflet-marker-icon, .leaflet-control"))) return;
    close();
  };
  const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
  document.addEventListener("pointerdown", onDown, true);
  document.addEventListener("keydown", onKey);

  function close() {
    const c = cur;
    cur = null;
    if (c) map.closePopup(c.popup);
  }

  function open(ref: PinRef, content: PinContent) {
    if (cur) {
      cur.ref = ref;
      cur.popup.setLatLng(content.at).setContent(content.html);
      if (!map.hasLayer(cur.popup)) cur.popup.openOn(map);
      return;
    }
    const popup = L.popup({
      className: "pd-pop",
      maxWidth: 320,
      minWidth: 240,
      offset: [0, -14],
      autoPanPadding: [24, 24],
      closeOnClick: true,
      autoClose: true,
    })
      .setLatLng(content.at)
      .setContent(content.html);
    popup.on("remove", () => {
      if (cur?.popup === popup) cur = null;
    });
    cur = { ref, popup };
    popup.openOn(map);
  }

  /** Call after the pins are redrawn: new data in the open card, or close it if `get` returns null. */
  function refresh(get: (ref: PinRef) => PinContent | null) {
    if (!cur) return;
    const c = get(cur.ref);
    if (!c) return close();
    cur.popup.setLatLng(c.at).setContent(c.html);
  }

  /**
   * After the map moved by itself (e.g. flew to the case just tapped), bring the open card fully into view again.
   * Leaflet only pans for a card when it opens, so open the same card once more.
   */
  function repan() {
    const c = cur;
    if (!c) return;
    map.closePopup(c.popup); // its "remove" clears cur
    cur = c;
    c.popup.openOn(map);
  }

  function destroy() {
    document.removeEventListener("pointerdown", onDown, true);
    document.removeEventListener("keydown", onKey);
    cur = null;
  }

  return { open, refresh, close, repan, destroy, current: () => cur?.ref ?? null };
}
export type PinPopup = ReturnType<typeof createPinPopup>;
