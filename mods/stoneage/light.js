// Light in the cave, built only from what gpui-kit can draw (translucent shapes, linear gradients, opacity loops):
// sprites cannot be relit, so light is a warm or cool veil laid over them, which is also how the people and
// furniture "catch" it. Everything here is drawn above the floor items and below the UI.
//
//   dayLight(date)   the time of day, interpolated by the minute: room veil, sky, window light, torch strength
//   lightLayer(...)  the elements: night/dusk veil, torch pools on wall and floor, fire glow from the grill and
//                    the kiln, daylight shafts from the windows, ambient occlusion along the wall's foot
import { div, PathBuilder, Background } from "gpui-kit";
import { COLOR } from "./ui.js";

// [minute of day, veil colour, veil alpha, torch strength 0..1, window light colour, window alpha, sky top, sky bottom, stars]
const KEYS = [
  [0,    "#141a3a", 0.46, 1.0,  "#9fb7ff", 0.05, "#141c38", "#2a3766", true],
  [330,  "#141a3a", 0.46, 1.0,  "#9fb7ff", 0.05, "#141c38", "#2a3766", true],
  [390,  "#ff8f6b", 0.14, 0.7,  "#ffc49a", 0.10, "#9cc3e6", "#f4b98a", false],
  [480,  "#fff2d0", 0.0,  0.35, "#fff4d6", 0.14, "#7fc4f0", "#c4e6f8", false],
  [990,  "#fff2d0", 0.0,  0.35, "#fff4d6", 0.14, "#7fc4f0", "#c4e6f8", false],
  [1080, "#ff8a3a", 0.12, 0.55, "#ffb070", 0.16, "#f7c98b", "#f29a6b", false],
  [1170, "#3b2a6e", 0.30, 0.85, "#e07a5f", 0.08, "#3a3a6e", "#e07a5f", false],
  [1260, "#141a3a", 0.46, 1.0,  "#9fb7ff", 0.05, "#141c38", "#2a3766", true],
  [1440, "#141a3a", 0.46, 1.0,  "#9fb7ff", 0.05, "#141c38", "#2a3766", true],
];

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (rgb) => "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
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

// A soft round light: three nested discs, brightest in the middle.
function pool(x, y, r, color, a) {
  return [[1, 0.25], [0.78, 0.4], [0.56, 0.6], [0.34, 1]].map(([k, o]) =>
    div().absolute().left(Math.round(x - r * k)).top(Math.round(y - r * k)).size(Math.round(2 * r * k)).rounded_full().bg(color).opacity(a * o));
}
// Flat ellipse of light on the floor.
function floorPool(x, y, w, h, color, a) {
  return [[1, 0.5], [0.6, 1]].map(([k, o]) =>
    div().absolute().left(Math.round(x - (w * k) / 2)).top(Math.round(y - (h * k) / 2)).w(Math.round(w * k)).h(Math.round(h * k)).rounded_full().bg(color).opacity(a * o));
}
const flicker = (el, seed, motion) => (motion ? el.loop("opacity", { from: 0.78, to: 1, period: 1100 + (seed % 9) * 97 }) : el);

// ctx: { W, H, S, wallBottom, torches: [{x, y}], fires: [{x, y, r, k}], windows: [{x, y, w, h}], motion }
export function lightLayer(L, ctx) {
  const { W, H, S, wallBottom, motion } = ctx;
  const els = [];
  // ambient occlusion: the wall darkens where it meets the floor, the floor just below the ledge too
  els.push(div().absolute().left(0).top(wallBottom - 10 * S).w(W).h(10 * S).child(shade(180, COLOR.shadow, 0, 0.22)));
  els.push(div().absolute().left(0).top(wallBottom).w(W).h(8 * S).child(shade(180, COLOR.shadow, 0.28, 0)));
  // the room's veil for dawn, dusk and night (light sources are drawn after it, so they cut through)
  if (L.veilA > 0.01) els.push(div().absolute().left(0).top(0).w(W).h(H).bg(L.veil).opacity(L.veilA));
  // daylight through the windows: a shaft slanting down-right (sun from the upper left) and a patch on the floor
  if (L.winA > 0.06 && !L.dark) for (const r of ctx.windows) {
    const dx = 26 * S, top = r.y + r.h - 10, bottom = wallBottom + 14 * S, w = r.w - 28;
    const box = div().absolute().left(Math.round(r.x + 14)).top(Math.round(top)).w(Math.round(w + dx)).h(Math.round(bottom - top));
    const pw = (w / (w + dx)) * 100, px = (dx / (w + dx)) * 100;
    const shape = PathBuilder.fill().add_polygon([["0%", "0%"], [`${pw}%`, "0%"], ["100%", "100%"], [`${px}%`, "100%"]], true).build();
    els.push(box.child(globalThis.window.paint_path(shape, Background.linear_gradient(180, alpha(L.win, L.winA * 1.25), alpha(L.win, 0))).absolute().top(0).left(0).size_full()));
    els.push(...floorPool(r.x + r.w / 2 + dx, bottom + 4 * S, r.w * 0.9, 12 * S, L.win, L.winA * 0.9));
  }
  // torches: a warm pool on the rock around the flame, a patch on the floor below, a bright core on the flame
  ctx.torches.forEach((t, i) => {
    const k = L.torch;
    const g = div().absolute().left(0).top(0).w(W).h(H).children([
      ...pool(t.x, t.y, 34 * S, COLOR.torch, 0.16 * k),
      ...floorPool(t.x, wallBottom + 10 * S, 80 * S, 14 * S, COLOR.torch, 0.1 * k),
      ...pool(t.x, t.y, 6 * S, COLOR.torchCore, 0.45),
    ]);
    els.push(flicker(g, Math.round(t.x), motion));
  });
  // fire: grill embers, the kiln's mouth (stronger when it works hard)
  for (const f of ctx.fires) {
    const g = div().absolute().left(0).top(0).w(W).h(H).children([
      ...pool(f.x, f.y, f.r, COLOR.fire, 0.2 * f.k * (0.6 + L.torch * 0.6)),
      ...floorPool(f.x, f.floor, f.r * 2.4, 12 * S, COLOR.fire, 0.08 * f.k * (0.6 + L.torch * 0.6)),
    ]);
    els.push(flicker(g, Math.round(f.x) + 3, motion));
  }
  return els;
}

// A full-size vertical gradient (angle 180 = top to bottom) from alpha a0 to a1 of one colour.
function shade(angle, color, a0, a1) {
  const rect = PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
  return globalThis.window.paint_path(rect, Background.linear_gradient(angle, alpha(color, a0), alpha(color, a1))).absolute().top(0).left(0).size_full();
}
