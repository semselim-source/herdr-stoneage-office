// Time of day → light values (pure: no gpui, testable with node: art-src/test-light.mjs). Drawn by light.js.
// [minute of day, veil colour, veil alpha, torch strength 0..1, window light colour, window alpha, sky top, sky bottom, stars]
const KEYS = [
  [0,    "#141a3a", 0.46, 1.0,  "#9fb7ff", 0.05, "#141c38", "#2a3766", true],
  [330,  "#141a3a", 0.46, 1.0,  "#9fb7ff", 0.05, "#141c38", "#2a3766", true],
  [390,  "#ffa070", 0.17, 0.7,  "#ffd0a0", 0.15, "#a9c6ea", "#f7b886", false],
  [480,  "#fff2d0", 0.0,  0.35, "#fff4d6", 0.14, "#7fc4f0", "#c4e6f8", false],
  [990,  "#fff2d0", 0.0,  0.35, "#fff4d6", 0.14, "#7fc4f0", "#c4e6f8", false],
  [1080, "#ff7f2e", 0.17, 0.55, "#ffa860", 0.22, "#f7c07a", "#ef8a5a", false],
  [1170, "#3b2a6e", 0.30, 0.85, "#e07a5f", 0.08, "#3a3a6e", "#e07a5f", false],
  [1260, "#141a3a", 0.46, 1.0,  "#9fb7ff", 0.05, "#141c38", "#2a3766", true],
  [1440, "#141a3a", 0.46, 1.0,  "#9fb7ff", 0.05, "#141c38", "#2a3766", true],
];

export const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (rgb) => "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
export const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
const lerp = (a, b, t) => a + (b - a) * t;
export const alpha = (c, a) => c + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0");

export function dayLight(date) {
  const m = date.getHours() * 60 + date.getMinutes();
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= m) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = b[0] === a[0] ? 0 : (m - a[0]) / (b[0] - a[0]);
  return {
    veil: mix(a[1], b[1], t), veilA: lerp(a[2], b[2], t),
    torch: lerp(a[3], b[3], t),
    win: mix(a[4], b[4], t), winA: lerp(a[5], b[5], t),
    sky: { top: mix(a[6], b[6], t), bottom: mix(a[7], b[7], t), stars: t < 0.5 ? a[8] : b[8] },
    dark: lerp(a[2], b[2], t) > 0.25,
  };
}

