// Doubles: colour helpers (pure, no DOM).

/** Parse a computed CSS colour ("rgb(r, g, b)", "rgba(...)" or "#rrggbb") to [r, g, b]. */
export function parseColor(s) {
  const hex = /^#([0-9a-f]{6})$/i.exec(s.trim());
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
  const nums = s.match(/[\d.]+/g);
  if (!nums || nums.length < 3) throw new Error(`not a colour: ${s}`);
  return nums.slice(0, 3).map(Number);
}

/** Mix two colours: t = 0 gives a, t = 1 gives b. Returns "rgb(r g b)". */
export function mix(a, b, t) {
  const [ca, cb] = [parseColor(a), parseColor(b)];
  const c = ca.map((x, i) => Math.round(x + (cb[i] - x) * Math.min(1, Math.max(0, t))));
  return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(color) {
  const [r, g, b] = parseColor(color).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const DARK_TEXT = '#14161f';
export const LIGHT_TEXT = '#eef0f7';

/** True when dark text reads better than light text on this background. */
export function wantsDarkText(bg) {
  const l = luminance(bg);
  const onDark = (l + 0.05) / (luminance(DARK_TEXT) + 0.05);
  const onLight = (luminance(LIGHT_TEXT) + 0.05) / (l + 0.05);
  return onDark > onLight;
}
