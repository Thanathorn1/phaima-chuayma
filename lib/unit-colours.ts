/**
 * One colour per unit on the maps (Film, 27 Nov 2026: two units out at once must be told apart, and which case each
 * is heading to). The same unit always gets the same colour (from its id), on the centre map, its route line and label.
 * Colour is never the only signal: the unit's name is always written next to its dot.
 * Red and green are left out: red is a critical case pin, green is an available base.
 */
export const UNIT_COLOURS = ["#1d4ed8", "#c2410c", "#7e22ce", "#0f766e", "#be185d", "#a16207", "#334155"] as const;

export function unitColour(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return UNIT_COLOURS[h % UNIT_COLOURS.length];
}
