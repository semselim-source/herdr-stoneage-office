// Design tokens and the small shared pieces built from them: one place for the office's colours, light, shadow
// and type, so every sign, caption and shadow in the room is drawn the same way.
import { div } from "gpui-kit";

export const COLOR = {
  ink: "#2b1d12",        // darkest outline brown (text on parchment, shadows)
  shadow: "#1a1008",
  parchment: "#f3e3c2",
  parchmentEdge: "#8a6a44",
  wood: "#7a4f2c",
  woodLight: "#a8743f",
  woodDark: "#4a2e18",
  stone: "#8d8478",
  stoneDark: "#5c554c",
  stoneLight: "#b8afa1",
  bone: "#efe4cf",
  leather: "#8c5a34",
  textLight: "#fff4dc",
  textDim: "#d8c8b0",
  torch: "#ffb347",
  torchCore: "#ffd98a",
  fire: "#ff8a3d",
  moon: "#9fb7ff",
};

// Agent status and machine state colours (system information).
export const STATUS = { working: "#3d8be0", blocked: "#e05252", done: "#58c26b", idle: "#9aa0aa", unknown: "#d9a441" };
export const LEVEL = {
  unknown: "#9aa0aa", offline: "#6b6b6b", idle: "#d8c8b0", active: "#ffcf6b", high: "#ff9f43", warning: "#ff5a4f",
  ok: "#8fe08a", running: "#ffcf6b", failed: "#ff5a4f",
};

export const TYPE = { small: 8, body: 9, label: 10, title: 11 };

// Contact shadow: one soft ellipse plus a darker core right under the contact line, sized by the footprint
// width. Used for furniture, machines, walkers and resting animals alike. `x` is the left edge, `base` the
// contact line (feet / legs), `w` the footprint width, all in screen px; S is screen px per sprite px.
export function contactShadow(x, base, w, S) {
  const h = Math.max(4 * S, Math.min(8 * S, Math.round(w * 0.2)));
  const core = Math.round(w * 0.62);
  return [
    div().absolute().left(Math.round(x)).top(Math.round(base - h * 0.55)).w(Math.round(w)).h(h).rounded_full().bg(COLOR.shadow).opacity(LIGHT_CFG.contactShadowOpacity * 0.6),
    div().absolute().left(Math.round(x + (w - core) / 2)).top(Math.round(base - h * 0.3)).w(core).h(Math.round(h * 0.55)).rounded_full().bg(COLOR.shadow).opacity(LIGHT_CFG.contactShadowOpacity * 0.55),
  ];
}

// ── Prehistoric UI pieces ────────────────────────────────────────────────────────────────────────────────────
// System information is carved/burnt into hard materials (wood plank, stone tablet, leather tag); what characters
// say is written on parchment. The two never share a look, so a status is never mistaken for a line of dialogue.

// Wooden nameplate plank (agent at a desk). focused: freshly sanded, bone-coloured edge.
export function plank(focused) {
  return div().h(16).px(5).gap(4).rounded(2).flex().items_center()
    .bg(focused ? COLOR.woodLight : COLOR.wood).border_1().border_color(focused ? COLOR.bone : COLOR.woodDark)
    .text_size(TYPE.label).text_color(COLOR.textLight);
}

// Stone tablet caption (machines): name carved on top, the reading below in its state colour.
// `pips`: one small glowing stone per loaded model (up to 4), beside the name. No `reading` (narrow strips):
// a one-line tablet, the state shown by the dot alone.
// `gauge` (0..1 or null): a thin bar under the reading, filled to the machine's real GPU load (no bar when unknown).
export function tablet(title, reading, level, pips = 0, gauge = null) {
  return div().px(4).py(1).rounded(3).bg(COLOR.stoneDark).border_1().border_color(COLOR.stone)
    .flex().flex_col().items_center()
    .child(div().flex().items_center().gap(2)
      .child(div().text_size(TYPE.body).font_bold().text_color(COLOR.bone).whitespace_nowrap().child(title))
      .children(Array.from({ length: Math.min(4, pips) }, () => div().size(4).rounded(1).bg(LEVEL.active)))
      .when(!reading, (el) => el.child(div().size(5).rounded_full().bg(LEVEL[level] ?? LEVEL.unknown))))
    .when(Boolean(reading), (el) => el.child(div().flex().items_center().gap(3)
      .child(div().size(5).rounded_full().bg(LEVEL[level] ?? LEVEL.unknown))
      .child(div().text_size(TYPE.small).text_color(LEVEL[level] ?? LEVEL.unknown).whitespace_nowrap().child(reading))))
    .when(gauge != null && Boolean(reading), (el) => el.child(div().w_full().h(3).mt(1).rounded(1).bg(COLOR.ink)
      .child(div().h_full().rounded(1).w(`${Math.round(Math.max(0, Math.min(1, gauge)) * 100)}%`).bg(LEVEL[level] ?? LEVEL.active))));
}

// Parchment speech bubble (dialogue): warm paper, dark ink, a slightly squared, hand-cut corner.
export function parchment() {
  return div().px(5).h(16).flex().items_center().rounded(4).bg(COLOR.parchment).border_1().border_color(COLOR.parchmentEdge)
    .text_size(TYPE.label).font_bold().whitespace_nowrap();
}

// Leather tag button with bone stitching colour.
export function leatherButton() {
  return div().flex().items_center().gap(4).px(5).h(18).rounded(3).bg(COLOR.leather).border_1().border_color(COLOR.woodDark)
    .text_size(TYPE.label).font_bold().text_color(COLOR.bone).cursor_pointer();
}

// ── Reduced motion ───────────────────────────────────────────────────────────────────────────────────────────
// gpui-kit cannot tell us the OS "reduce motion" setting, so the office has its own switch (the 🐢 button). While
// it is on, every decorative loop, text cycle and animated sprite rests (see motion.js). Walking keeps working.
export { MOTION } from "./motion.js"; // (the policy lives in motion.js; nothing patches gpui-kit any more)

// ── Light settings (owner's values, 2026-12-12) ──────────────────────────────────────────────────────────────
//   ambientIntensity    how dark the room gets at night (veil opacity at full night)
//   torchIntensity      strength of torch and fire light
//   lightRadiusFactor   size of light pools
//   moonlightIntensity  cool light through the windows at night
//   contactShadowOpacity  the shadow under everything standing on the floor
export const LIGHT_CFG = { ambientIntensity: 0.38, torchIntensity: 0.85, lightRadiusFactor: 0.95, moonlightIntensity: 0.25, contactShadowOpacity: 0.35,
  // V6 atmosphere: the cave is always a little dim (its fires stand out against it), a colour grade by the part of
  // the day, and a haze high on the back wall (farther = paler)
  caveAmbient: 0.1, firePoolBoost: 1.3, gradeIntensity: 1, wallHaze: 0.14 };
// colour grade per part of the day: [colour, alpha]
export const GRADE = { morning: ["#ffb08a", 0.05], day: ["#fff0c8", 0.025], sunset: ["#ff8a3d", 0.075], night: ["#4a3a8a", 0.06] };

// Quality modes (the ⚙ button, shared "stoneage.quality"): low = no flicker, no moonlight shafts, no outdoor life,
// fewer droplets and light rings; balanced = default; high = more rings, wider halos.
export const QUALITY = { mode: "balanced" };
export const q = () => QUALITY.mode;
