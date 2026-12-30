// Light in the cave, built only from what gpui-kit can draw (translucent shapes, linear gradients, opacity loops):
// sprites cannot be relit, so light is a warm or cool veil laid over them, which is also how the people and
// furniture "catch" it. Everything here is drawn above the floor items and below the UI.
//
// This file is the ONE place light is computed and drawn (main.js only hands it positions):
//
//   dayLight(date)    the time of day, interpolated by the minute: room veil, sky, window light, torch strength
//   backLight(L, ctx) drawn behind the people and furniture (it falls on the wall and the floor):
//                     window light — daylight shafts with dust motes, or moonlight shafts — and the dark ends
//                     of the strip (architectural shadow)
//   lightLayer(L, ctx) drawn above them, below the UI: ambient occlusion along the wall's foot, the room's veil
//                     (dawn, dusk, night), the moonlit views redrawn above the veil (the outside never darkens
//                     like the room), torch pools, fire glow (grill, kiln), monitor emission, the floor lamp
//
// Layers, in order: ambient (veil) · daylight / moonlight (back) · local fire · torches · monitors · contact and
// architectural shadow (AO here, contact shadows in main.js groundShadows). Nothing here takes clicks: no handlers,
// so pointer events reach what is below. The operational UI (labels, tablets, buttons) is drawn after all light.
import * as M from "./motion.js";
import { div, PathBuilder, Background } from "gpui-kit";
import { COLOR, LIGHT_CFG, GRADE, q } from "./ui.js";
import { image } from "gpui-kit";

import { dayLight, alpha } from "./daylight.js";
export { dayLight, alpha };

// A soft round light: three nested discs, brightest in the middle.
const RINGS = { low: [[1, 0.45], [0.5, 1]], balanced: [[1, 0.25], [0.78, 0.4], [0.56, 0.6], [0.34, 1]],
  high: [[1.25, 0.12], [1, 0.22], [0.84, 0.34], [0.68, 0.48], [0.52, 0.66], [0.34, 1]] };
function pool(x, y, r, color, a) {
  r *= LIGHT_CFG.lightRadiusFactor;
  return (RINGS[q()] ?? RINGS.balanced).map(([k, o]) =>
    div().absolute().left(Math.round(x - r * k)).top(Math.round(y - r * k)).size(Math.round(2 * r * k)).rounded_full().bg(color).opacity(a * o));
}
// Flat ellipse of light on the floor.
function floorPool(x, y, w, h, color, a) {
  return [[1, 0.5], [0.6, 1]].map(([k, o]) =>
    div().absolute().left(Math.round(x - (w * k) / 2)).top(Math.round(y - (h * k) / 2)).w(Math.round(w * k)).h(Math.round(h * k)).rounded_full().bg(color).opacity(a * o));
}
const flicker = (el, seed, motion) => (motion && q() !== "low" ? el.map((e) => M.loop(e, "opacity", { from: 0.78, to: 1, period: 1100 + (seed % 9) * 97 })) : el);

// ctx: { W, H, S, wallBottom, torches: [{x, y}], fires: [{x, y, r, k}], windows: [{x, y, w, h}], motion }
export function lightLayer(L, ctx) {
  const { W, H, S, wallBottom, motion } = ctx;
  const els = [];
  // ambient occlusion: the wall darkens where it meets the floor, the floor just below the ledge too
  els.push(div().absolute().left(0).top(wallBottom - 10 * S).w(W).h(10 * S).child(shade(180, COLOR.shadow, 0, 0.22)));
  els.push(div().absolute().left(0).top(wallBottom).w(W).h(8 * S).child(shade(180, COLOR.shadow, 0.28, 0)));
  // the wall's haze: high up, the back wall fades towards a pale (by night: dark) dusty air — depth
  if (LIGHT_CFG.wallHaze > 0) els.push(div().absolute().left(0).top(0).w(W).h(Math.round(wallBottom * 0.75))
    .child(shade(180, L.dark ? "#1a1830" : "#e8dcc6", LIGHT_CFG.wallHaze, 0)));
  // the cave is always a little dim: its fires and torches (drawn after) stand out against it
  if (LIGHT_CFG.caveAmbient > 0) els.push(div().absolute().left(0).top(0).w(W).h(H).bg("#1a1008").opacity(LIGHT_CFG.caveAmbient));
  // the room's veil for dawn, dusk and night (light sources are drawn after it, so they cut through)
  const veilA = L.veilA * (LIGHT_CFG.ambientIntensity / 0.46);
  if (veilA > 0.01) els.push(div().absolute().left(0).top(0).w(W).h(H).bg(L.veil).opacity(veilA));
  // colour grade for the part of the day (warm rose mornings, amber sunsets, blue-violet nights)
  const gr = GRADE[ctx.part];
  if (gr && LIGHT_CFG.gradeIntensity > 0) els.push(div().absolute().left(0).top(0).w(W).h(H).bg(gr[0]).opacity(gr[1] * LIGHT_CFG.gradeIntensity));
  // night: the views outside stay visible — the moonlit sky and land are drawn again over the room's darkness
  if (L.sky.stars) for (const r of ctx.windows)
    if (r.k != null) els.push(image(`mods/stoneage/assets/w-window-${r.k}-nv.webp`).absolute().left(r.x).top(r.y).w(r.w).h(r.h).opacity(0.85));
  // torches: a warm pool on the rock around the flame, a patch on the floor below, a bright core on the flame
  ctx.torches.forEach((t, i) => {
    const k = L.torch * LIGHT_CFG.torchIntensity;
    const g = div().absolute().left(0).top(0).w(W).h(H).children([
      ...pool(t.x, t.y, 34 * S, COLOR.torch, 0.16 * k * LIGHT_CFG.firePoolBoost),
      ...floorPool(t.x, wallBottom + 10 * S, 80 * S * LIGHT_CFG.lightRadiusFactor, 14 * S, COLOR.torch, 0.1 * k * LIGHT_CFG.firePoolBoost),
      ...(t.noCore ? [] : pool(t.x, t.y, 6 * S, COLOR.torchCore, 0.45)),
    ]);
    els.push(flicker(g, Math.round(t.x), motion));
  });
  // fire: grill embers, the kiln's mouth (stronger when it works hard)
  for (const f of ctx.fires) {
    const g = div().absolute().left(0).top(0).w(W).h(H).children([
      ...pool(f.x, f.y, f.r, COLOR.fire, 0.2 * f.k * (0.6 + L.torch * 0.6) * LIGHT_CFG.torchIntensity * LIGHT_CFG.firePoolBoost),
      ...floorPool(f.x, f.floor, f.r * 2.4 * LIGHT_CFG.lightRadiusFactor, 12 * S, COLOR.fire, 0.09 * f.k * (0.6 + L.torch * 0.6) * LIGHT_CFG.torchIntensity * LIGHT_CFG.firePoolBoost),
    ]);
    els.push(flicker(g, Math.round(f.x) + 3, motion));
  }
  // glowing mushrooms: a soft teal light, strong in the dark, barely there by day (pulsing gently)
  for (const m of ctx.glows ?? []) {
    const a = L.dark ? 0.32 : 0.08 + L.veilA * 0.3;
    const gl = div().absolute().left(0).top(0).w(W).h(H).children([...pool(m.x, m.y, 18 * S, "#5ff0e0", a), ...pool(m.x, m.y, 7 * S, "#c8fff6", a * 0.8)]);
    els.push(flicker(gl, Math.round(m.x) + 7, motion));
  }
  // after dark: busy screens glow in their state colour (a soft disc centred on the slate, no box — anything solid
  // would sit on whoever walks past), and the floor lamp if there is one
  if (L.dark) {
    for (const m of ctx.screens ?? [])
      for (const [r, o] of [[0.85, 0.07], [0.6, 0.09], [0.4, 0.11]])
        els.push(div().absolute().left(m.x - m.r * r).top(m.y - m.r * r).size(2 * m.r * r).rounded_full().bg(m.color).opacity(o));
    if (ctx.lamp) {
      const { x, y } = ctx.lamp;
      els.push(div().absolute().left(x - 34 * S).top(y - 26 * S).size(68 * S).rounded_full().bg("#ffd98a").opacity(0.16));
      els.push(div().absolute().left(x - 18 * S).top(y - 12 * S).size(36 * S).rounded_full().bg("#ffe2a0").opacity(0.2));
    }
  }
  return els;
}

// Behind the people and furniture. ctx: { W, H, S, wallBottom, windows: [{x, y, w, h}], motion }
// One window-light model: a shaft slanting down-right (sun from the upper left; straight down by moonlight) and a
// patch on the floor where it lands; by day a few dust motes drift in it.
export function backLight(L, ctx) {
  const { W, H, S, wallBottom, motion } = ctx;
  const els = [];
  // moonlight: a cool shaft from each window onto the floor
  if (L.sky.stars) for (const r of ctx.windows) {
    if (q() === "low") continue;
    const m = LIGHT_CFG.moonlightIntensity, dx = 20 * S, top = r.y + r.h - 10, bottom = wallBottom + 14 * S, w = r.w - 34;
    const box = div().absolute().left(Math.round(r.x + 17)).top(Math.round(top)).w(Math.round(w + dx)).h(Math.round(bottom - top));
    const pw = (w / (w + dx)) * 100, px = (dx / (w + dx)) * 100;
    const shape = PathBuilder.fill().add_polygon([["0%", "0%"], [`${pw}%`, "0%"], ["100%", "100%"], [`${px}%`, "100%"]], true).build();
    els.push(box.child(globalThis.window.paint_path(shape, Background.linear_gradient(180, alpha(COLOR.moon, m * 0.55), alpha(COLOR.moon, 0))).absolute().top(0).left(0).size_full()));
    els.push(...floorPool(r.x + r.w / 2 + dx, bottom + 4 * S, r.w * 0.85, 11 * S, COLOR.moon, m * 0.45));
  }
  // daylight through the windows: a shaft slanting down-right (sun from the upper left) and a patch on the floor
  if (L.winA > 0.06 && !L.dark) for (const r of ctx.windows) {
    const dx = 26 * S, top = r.y + r.h - 10, bottom = wallBottom + 14 * S, w = r.w - 28;
    const box = div().absolute().left(Math.round(r.x + 14)).top(Math.round(top)).w(Math.round(w + dx)).h(Math.round(bottom - top));
    const pw = (w / (w + dx)) * 100, px = (dx / (w + dx)) * 100;
    const shape = PathBuilder.fill().add_polygon([["0%", "0%"], [`${pw}%`, "0%"], ["100%", "100%"], [`${px}%`, "100%"]], true).build();
    els.push(box.child(globalThis.window.paint_path(shape, Background.linear_gradient(180, alpha(L.win, L.winA * 1.25), alpha(L.win, 0))).absolute().top(0).left(0).size_full()));
    els.push(...floorPool(r.x + r.w / 2 + dx, bottom + 4 * S, r.w * 0.9, 12 * S, L.win, L.winA * 0.9));
  }
  // dust motes in the daylight (still under reduced motion and on low quality)
  if (L.winA > 0.06 && !L.dark && motion && q() !== "low") ctx.windows.forEach((r, i) => {
    const top = r.y + r.h, bottom = wallBottom + 14 * S;
    for (let k = 0; k < 4; k++) {
      const mx = r.x + r.w * 0.3 + ((i * 37 + k * 23) % Math.max(10, Math.round(r.w * 0.5))) + 8 * S * (k / 4);
      const my = top + 6 + ((i * 53 + k * 41) % Math.max(10, Math.round(bottom - top - 12)));
      els.push(div().absolute().left(mx).top(my).size(Math.max(2, S)).rounded_full().bg("#fffbe8")
        .map((e) => M.loop(e, "opacity", { from: 0.1, to: 0.75, period: 1800 + k * 470 }))
        .map((e) => M.loop(e, "left", { from: mx - 3 * S, to: mx + 3 * S, period: 5200 + k * 900 }))
        .map((e) => M.loop(e, "top", { from: my - 2 * S, to: my + 2 * S, period: 4300 + k * 700 })));
    }
  });
  // architectural shadow: the strip's ends fall off into the dark of the cave
  for (let k = 0; k < 5; k++) {
    const w = 26 * (5 - k);
    els.push(div().absolute().left(0).top(0).w(w).h(H).bg("#140c06").opacity(0.045));
    els.push(div().absolute().left(W - w).top(0).w(w).h(H).bg("#140c06").opacity(0.045));
  }
  return els;
}

// A full-size vertical gradient (angle 180 = top to bottom) from alpha a0 to a1 of one colour.
function shade(angle, color, a0, a1) {
  const rect = PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
  return globalThis.window.paint_path(rect, Background.linear_gradient(angle, alpha(color, a0), alpha(color, a1))).absolute().top(0).left(0).size_full();
}
