// The room's fixtures: wall pieces, the door, weather in the windows, seasonal touches.
// Each function returns elements positioned in the scene's px.
import * as M from "./motion.js";
import { div, image } from "gpui-kit";
import { run } from "herdr";
import * as A from "./art.js";
import { t as TX } from "./strings.js";
import { COLOR } from "./ui.js";

const TRIM = "#8c7a68";
const TRIM_SHADE = "#5a4a3c";
const INK = "#5b4a5e";
const PAPER = "#fffdf8";
const CURTAINS = [["#f9bfd0", "#ee9db5"], ["#bfe8d4", "#98d4b9"], ["#d3c4f5", "#b7a3e8"], ["#fbe3a0", "#f0cd72"]];
const SILL_POTS = ["t-ammonite", "t-bonetoy"];

// A window: sky and weather behind white trim, curtains tied back, a flower on the sill.
// A cave window: an irregular rounded hole in the rock (frame sprite "w-window") through which one continuous
// prehistoric panorama ("bg-panorama", 4:1) is seen. The panorama is laid out across the whole scene width, so
// neighbouring windows show neighbouring slices of the same valley. Sky tint follows the time of day; weather
// (rain, snow, fog) still falls in front of it.
let SCENE_W = 1400;
export const setSceneWidth = (w) => { SCENE_W = w; };
// The current chase pass, set by main.js: { n, t1, moving }. A gpui `loop` goes there AND back, so each pass is
// drawn once where the runners are now and then sent to the far end with one linear transition (one way).
let CHASE = { n: 0, t1: 0, moving: false };
export const setChase = (c) => { CHASE = c; };
// Comic chases in the valley behind the windows. The runners move along one line across the WHOLE scene, so they
// show up only where a window is, vanish behind the rock between windows and pop up in the next one. Which chase
// runs changes every 10 minutes (wall clock); a chase crosses about once a minute, daytime only.
// [runner, chaser, direction (1 = to the right), gap between them in px]
const CHASES = [
  ["chase-dino", "chase-sabre", 1, 70],      // the baby dino flees, the sabre-tooth cat is right behind it
  ["chase-sabre", "chase-momdino", -1, 80],  // ...until mum turns up: now the cat runs the other way
  ["chase-caveman", "chase-bird", 1, 75],    // a little caveman with a club, chased by a giant bird
];
const CHASE_PERIOD = 75000;
// `extras`: (cl) => elements drawn inside the view, clipped to the hole (the lake creature, the flock …).
export function windowPane(x, y, w, h, sky, weather, k = 0, extras = null) {
  // Pre-cut window art (art-src/build_windows.py): the panorama slice k, masked to the exact hole, under the rim.
  const name = `w-window-${k % 8}${sky.stars ? "-n" : ""}`;
  const S = A.S;
  const cl = { x: w * 0.14, y: h * 0.17, w: w * 0.72, h: h * 0.6 }; // a box inside the hole; the rim hides its edges
  let runners = [];
  if (!sky.stars) {
    const [runner, chaser, dir, gap] = CHASES[Math.floor(new Date().getMinutes() / 10) % CHASES.length];
    const side = dir > 0 ? "" : "-l";
    const ground = cl.h * 0.92;
    const span = SCENE_W * 2.2; // ~40 % of the period they are far off-screen; a window takes ~3 s to cross
    const leg = (who, behind) => {
      const off = dir > 0 ? -behind : behind;
      const from = (dir > 0 ? -span + SCENE_W : SCENE_W + 120) + off - (x + cl.x);
      const to = (dir > 0 ? SCENE_W + 120 : -span + SCENE_W) + off - (x + cl.x);
      const P = CHASE_PERIOD, start = CHASE.n * P;
      const now0 = CHASE.moving ? CHASE.t1 : Date.now();
      const here = from + ((to - from) * Math.min(1, Math.max(0, (now0 - start) / P)));
      return div().id(`chase-${k}-${who}-${CHASE.n}`).absolute().top(0).w(1).h(cl.h).left(CHASE.moving ? to : here)
        .transition("left", { duration: Math.max(100, start + P - CHASE.t1), easing: "linear" })
        .child(A.clip(`${who}${side}`, 0, ground));
    };
    if (A.ANIM[`${runner}${side}`] && A.ANIM[`${chaser}${side}`]) runners = [leg(runner, 0), leg(chaser, gap)];
  }
  const scene = [...runners, ...(extras ? extras(cl) : [])];
  return div().absolute().left(x).top(y).w(w).h(h)
    .child(image(`mods/stoneage/assets/${name}.webp`).absolute().left(0).top(0).w(w).h(h))
    .when(scene.length > 0, (el) => el.child(div().absolute().left(cl.x).top(cl.y).w(cl.w).h(cl.h)
      .rounded(Math.round(h * 0.28)).overflow_hidden().children(scene)))
    .when(scene.length > 0, (el) => el.child(image("mods/stoneage/assets/w-window.png").absolute().left(0).top(0).w(w).h(h)))
    .when(!sky.stars && sky.top !== "#7fc4f0", (el) => el.child(div().absolute().left(w * 0.12).top(h * 0.14).w(w * 0.76).h(h * 0.62)
      .rounded(Math.round(h * 0.3)).bg(sky.bottom).opacity(0.18))); // dawn / dusk warmth
}

// A small puffy cloud at (x, y).
function cloud(x, y, opacity) {
  return [[0, 5, 30, 9], [6, 0, 12, 12], [15, 2, 10, 10]].map(([cx, cy, cw, ch]) =>
    div().absolute().left(x + cx).top(y + cy).w(cw).h(ch).rounded_full().bg("#ffffff").opacity(opacity));
}

function weatherIn(kind, w, h) {
  const n = (k, a, b) => a + ((k * 7919) % (b - a));
  if (kind === "rain" || kind === "storm") {
    // Streaks that flash at scattered spots (no up-and-down: a loop would make them fly back up).
    const drops = Array.from({ length: 12 }, (_, k) => div().absolute().left(n(k, 4, w - 6)).top(n(k * 5 + 3, 2, h - 9)).w(1).h(7)
      .bg("#e3eeff").map((e) => M.loop(e, "opacity", { from: 0, to: 0.9, period: 420 + (k % 5) * 110 })));
    if (kind === "storm") drops.push(div().absolute().left(0).top(0).w(w).h(h).bg("#ffffff")
      .map((e) => M.loop(e, "opacity", { from: 0, to: 0.45, period: 3800, easing: "ease-in" })));
    return drops;
  }
  if (kind === "snow") {
    return Array.from({ length: 11 }, (_, k) => {
      const x = n(k, 4, w - 6);
      // Flakes drift where they are (a vertical loop would make them fall and then rise again).
      const y = n(k * 3 + 1, 2, h - 5);
      return div().absolute().left(x).top(y).size(3).rounded_full().bg("#ffffff")
        .map((e) => M.loop(e, "left", { from: x - 3, to: x + 3, period: 1400 + (k % 3) * 300 }))
        .map((e) => M.loop(e, "top", { from: y - 1.5, to: y + 1.5, period: 2200 + (k % 4) * 300 }))
        .map((e) => M.loop(e, "opacity", { from: 0.45, to: 1, period: 1800 + (k % 5) * 260 }));
    });
  }
  if (kind === "clouds") {
    return [0, 1].map((k) => div().absolute().top(8 + k * 16).w(38 - k * 8).h(12).rounded_full().bg(k ? "#eef2f6" : "#ffffff")
      .map((e) => M.loop(e, "left", { from: -40, to: w, period: 26000 + k * 9000, easing: "linear" })));
  }
  if (kind === "fog") return [div().absolute().left(0).top(0).w(w).h(h).bg("#e8eef2").opacity(0.6)];
  return [];
}

// A framed picture, with a brass plate under it when it has something to say.
export function picture(x, y, [name, caption]) {
  const w = A.w(name), h = A.h(name);
  return div().absolute().left(x).top(y).w(w).flex().flex_col().items_center()
    .child(div().relative().w(w).h(h).child(A.still(name, 0, h)))
    .when(Boolean(caption), (el) => el.child(div().mt(3).px(4).py(1).rounded(3).bg("#f6d98a").border_1().border_color("#d9b45a")
      .flex().flex_col().items_center().text_size(7).font_bold().text_color("#6b4a1e").whitespace_nowrap()
      .children(caption.split("\n").map((l) => div().child(l)))));
}

// Something tall, standing against the wall with its bottom-left corner at (x, base).
export const against = (name, x, base) => A.still(name, x, base);

// A plant hanging from the ceiling.
export const hanging = (name, x) => A.still(name, x, A.h(name));

// The stone alarm clock: a songbird on a branch over a sandstone face with wooden hands showing the real time.
// For the first minute of every hour the bird pecks the shell bell (the "clock-ring" loop) and the clock shakes.
// Face centre and hand box in sprite px, measured on assets/clock-cat.png (25x44).
const FACE = { cx: 12.25, cy: 29.75, box: 16 };
export function clock(x, y, now) {
  const S = A.S;
  const ringing = now.getMinutes() === 0 && Boolean(A.SIZE["clock-ring"]);
  const name = ringing ? "clock-ring" : "clock-cat";
  const m = now.getMinutes();
  const h = ((now.getHours() % 12) * 5 + Math.floor(m / 12)) % 60;
  const hand = (file) => image(`mods/stoneage/assets/${file}.png`).absolute()
    .left((FACE.cx - FACE.box / 2) * S).top((FACE.cy - FACE.box / 2) * S).w(FACE.box * S).h(FACE.box * S);
  const two = (n) => String(n).padStart(2, "0");
  return div().absolute().left(x).top(y).w(A.w("clock-cat")).h(A.h("clock-cat"))
    .child(A.still(name, 0, A.h("clock-cat")))
    .child(hand(`clock-hh-${two(h)}`))
    .child(hand(`clock-hm-${two(m)}`))
    .child(hand("clock-pin"))
    .when(ringing, (el) => el.map((e) => M.loop(e, "left", { from: x - 1.5, to: x + 1.5, period: 180 })));
}

// The status board: a grey stone slab with the counts carved into it. Carved look = dark letters with a pale
// highlight one pixel lower; the row's colour survives only as a small pigment dot in front of it.
// The status board: a dark slate in a wooden frame, a carved title, one line per count with its status dot.
// Same materials as every other piece of system information (wood, stone, bone-coloured text).
// `compact` (short strips): one line of status dots and counts, so the board stays on the wall above the floor.
// compact: one line of coloured counts; with x == null it is not positioned (the caller places it)
export function whiteboard(x, y, compact, rows) {
  const W = 150;
  if (compact) {
    const shown = rows.filter(([, , show]) => show !== false);
    return div().map((e) => (x == null ? e : e.absolute().left(x).top(y))).px(4).h(14).rounded(3).bg(COLOR.stoneDark).border_1().border_color(COLOR.woodDark)
      .flex().items_center().gap(5).text_size(8).font_bold().font_family("Menlo").text_color(COLOR.bone)
      .children(shown.map(([color, text]) => div().flex().items_center().gap(2)
        .child(div().size(4).rounded_full().bg(color)).child((text.match(/\S+$/) ?? [""])[0])));
  }
  const line = (text, color) => div().flex().items_center().gap(5).h(10)
    .child(div().size(5).rounded_full().bg(color))
    .child(div().text_color(COLOR.bone).child(text));
  return div().absolute().left(x).top(y).w(W)
    .child(div().w(W).p(2).rounded(5).bg(COLOR.wood).border_2().border_color(COLOR.woodDark)
      .child(div().w_full().px(6).pt(2).pb(3).rounded(3).bg(COLOR.stoneDark).border_1().border_color(COLOR.ink)
        .flex().flex_col().text_size(9).font_bold().font_family("Menlo")
        .child(div().w_full().flex().justify_center().pb(1).mb(1).border_b_1().border_color(COLOR.stone)
          .child(div().text_size(8).text_color(COLOR.torchCore).child(TX.statusBoard)))
        .children(rows.filter(([, , show]) => show !== false).map(([color, text]) => line(text, color)))))
    // two rope loops hold the board on wall pegs
    .child(div().absolute().left(22).top(-7).w(10).h(10).rounded_full().border_2().border_color("#b98a4a"))
    .child(div().absolute().left(W - 32).top(-7).w(10).h(10).rounded_full().border_2().border_color("#b98a4a"));
}

// "DAYS SINCE LAST INCIDENT", flipped back to a blinking 0 while someone is blocked.
// The stone TV on the wall shows the days without an incident (green); while someone is blocked it flashes a red 0.
// Screen rectangle in sprite px, measured on assets/w-tv.png (42x44).
const TV_SCREEN = { x: 4.5, y: 15, w: 28, h: 17.5 };
export function incidentSign(x, y, h, days, now) {
  const S = A.S;
  const sc = TV_SCREEN;
  const ink = now ? "#ff7a7a" : "#8dffb0";
  const screen = div().absolute().left(sc.x * S).top(sc.y * S).w(sc.w * S).h(sc.h * S).rounded(3 * S).overflow_hidden()
    .bg(now ? "#2a0d10" : "#0d1f14").flex().flex_col().items_center().justify_center()
    .child(div().text_size(Math.max(6, 2.2 * S)).font_bold().text_color(ink).child(now ? "ALARM" : "KAZASIZ"))
    .child(div().text_size(Math.max(14, 7 * S)).font_bold().text_color(ink).child(String(now ? 0 : days))
      .when(now, (el) => el.map((e) => M.loop(e, "opacity", { from: 0.3, to: 1, period: 600 }))))
    .child(div().text_size(Math.max(6, 2.2 * S)).font_bold().text_color(ink).child(now ? "!!!" : "GÜN"))
    // a scanline drifting down the glass
    .child(div().absolute().left(0).w_full().h(Math.max(1, S / 2)).bg("#ffffff").opacity(0.12)
      .map((e) => M.loop(e, "top", { from: 0, to: sc.h * S, period: 2600, easing: "linear" })));
  return div().absolute().left(x).top(y).w(A.w("w-tv")).h(A.h("w-tv"))
    .child(A.still("w-tv", 0, A.h("w-tv")))
    .child(screen);
}

// The alarm bird: a little red dino-bird dozing in a hanging bone cage; while anybody is blocked it is wide awake
// and screaming, flapping in its cage (and the cage swings). A stone tag under it keeps the days-without-incident
// count (it replaced the stone TV). x, y: the cage's top-left.
// panic: the fire alarm is on (blocked for a long time): it flaps harder and a red glow flashes behind the cage.
export function alarmBird(x, y, days, alarm, panic = false) {
  const S = A.S, name = alarm && A.SIZE["w-alarmbird-alarm"] ? "w-alarmbird-alarm" : "w-alarmbird";
  if (!A.SIZE[name]) return div();
  const w = A.w(name), h = A.h(name);
  const swing = panic ? 3 * S : 1.5 * S;
  const cage = div().absolute().left(0).top(0).w(w).h(h).child(A.still(name, 0, h))
    .when(alarm, (el) => el.map((e) => M.loop(e, "left", { from: -swing, to: swing, period: panic ? 180 : 260 })));
  const glow = panic ? [div().absolute().left(-w * 0.4).top(-h * 0.1).w(w * 1.8).h(h * 1.2).rounded_full().bg("#ff3a3a")
    .map((e) => M.loop(e, "opacity", { from: 0.05, to: 0.4, period: 450 }))] : [];
  const tag = div().absolute().left(w / 2 - 26).top(h + 2).w(52).h(15).rounded(3).bg(COLOR.stoneDark).border_1()
    .border_color(alarm ? "#e05252" : COLOR.stone).flex().items_center().justify_center().text_size(8).font_bold()
    .text_color(alarm ? "#ff7a7a" : "#8dffb0").child(alarm ? "ALARM!" : `${TX.incidentFree ?? "KAZASIZ"} ${days}`);
  // (the shout pops out on the cage's left, the free wall side: on the right the portrait would cover it)
  const shout = alarm ? [div().absolute().right(w - 6).top(h * 0.3).px(3).py(1).rounded(3).bg("#fff4e0").border_1().border_color("#e05252")
    .text_size(8).font_bold().text_color("#c0302f").whitespace_nowrap()
    .map((e) => M.frames(e, ["KİİİK!", "KİİİİK!!", "ALARM!"], 450))] : [];
  return div().absolute().left(x).top(y).w(w).h(h + 18).children(glow).child(cage).child(tag).children(shout);
}

// A person's face in a box w wide: the top of their portrait sprite, `s` px per sprite pixel.
function face(who, w, s) {
  const name = `p-${who}`;
  return A.still(name, (w - A.w(name, s)) / 2, 2 * s + A.h(name, s), s);
}

// A gold-framed portrait of the busiest agent.
export function portrait(x, y, h, who) {
  const inner = Math.min(h - 30, 56);
  return div().absolute().left(x - 6).top(y).w(96).flex().flex_col().items_center().gap(2)
    .child(div().relative().w(72).h(inner + 8).rounded(4).bg(COLOR.woodLight).border_2().border_color(COLOR.woodDark)
      .child(div().absolute().left(4).top(4).w(60).h(inner - 4).rounded(3).overflow_hidden().bg("#bfe6f7")
        .child(who ? face(who.who, 60, 2) : div().size_full().flex().items_center().justify_center().text_size(18).text_color("#ffffff").child("?")))
      .child(A.still("t-star", 72 - A.w("t-star") + 5, A.h("t-star") - 6)))
    .child(div().w(96).py(1).rounded(2).bg(COLOR.wood).border_1().border_color(COLOR.woodDark).flex().flex_col().items_center().text_color(COLOR.bone)
      .child(div().text_size(7).font_bold().child(TX.employeeOfMonth))
      .child(div().max_w(90).truncate().text_size(8).child(who?.name ?? "vacant")));
}

// A call on the wall with everyone working from another machine: each tile shows how
// they're doing, and clicking one goes to their terminal.
export function videoWall(x, y, h, remotes) {
  const ring = { working: "#6aa9f0", blocked: "#f07a7a", done: "#7ad68f", idle: "#8a90a0" };
  const tile = (r) => {
    const st = r.status;
    return div().id(`call-${r.address}`).w(48).h(48).relative().overflow_hidden().rounded(6).bg("#cfe6f5")
      .border_2().border_color(ring[st] ?? ring.idle).cursor_pointer().tooltip(r.title)
      .on_click(() => run("pane.focus", { pane: r.pane }))
      .child(div().absolute().left(0).top(0).w(44).h(60).child(face(r.who, 44, 1.5))
        .when(st === "working", (el) => el.map((e) => M.loop(e, "top", { from: 0, to: -2, period: 320 }))))
      .when(st === "idle", (el) => el.child(div().absolute().left(0).top(0).size_full().bg("#2a2440").opacity(0.45))
        .child(div().absolute().right(3).top(1).text_size(8).font_bold().text_color("#e4dcff").map((e) => M.frames(e, ["z", "zZ", "zZz"], 900))))
      .when(st === "blocked", (el) => el.child(div().absolute().right(2).top(1).px(3).rounded(3).bg("#e05252")
        .text_size(9).font_bold().text_color("#ffffff").child("!").map((e) => M.loop(e, "opacity", { from: 0.4, to: 1, period: 600 }))))
      .when(st === "done", (el) => el.child(div().absolute().right(2).top(1).px(3).rounded(3).bg("#2f9a50")
        .text_size(9).font_bold().text_color("#ffffff").child("✓")))
      .child(div().absolute().left(0).bottom(0).w_full().h(10).bg("#3b3350cc").px(2).flex().items_center()
        .text_size(7).text_color("#ffffff").child(div().truncate().child(r.name)));
  };
  const machines = [...new Set(remotes.map((r) => r.machine))].join(", ");
  return div().absolute().left(x).top(y).p(4).bg("#4a3f5c").rounded(8).border_2().border_color("#6b5d80").flex().flex_col().gap(3)
    .child(div().flex().items_center().gap(4).max_w(48 * 3 + 6).text_size(8).font_bold()
      .child(div().size(5).flex_none().rounded_full().bg("#ff8a8a").map((e) => M.loop(e, "opacity", { from: 0.3, to: 1, period: 1200 })))
      .child(div().truncate().text_color("#efe8ff").child(`REMOTE · ${machines}`)))
    .child(div().flex().flex_wrap().gap(3).max_w(48 * 3 + 6).max_h(h - 22).overflow_hidden().children(remotes.slice(0, 6).map(tile)));
}

// The way in and out, on the back wall. Open while someone passes through.
// `lit`: the torch beside the door burns (dusk, night, dawn); by day the "-day" sprites show it unlit.
// The door is always drawn from the same stones (the "-day" sprites, whose torch is unlit); when the room is dark
// the burning wall torch is hung over that unlit torch, so day and night differ only by the flame, never by the
// stone pattern. Torch spot in the door sprite (sprite px, from art-src/door_day.sh): centre x 38, bracket foot
// 34.25 from the top, drawn at 40/52 of the wall torch's scale.
const DOOR_TORCH = { cx: 38, foot: 34.25, k: 40 / 52 };
export function door(x, base, open, lit = true) {
  const day = A.SIZE["door-day"] ? "-day" : "";
  const S = A.S;
  const w = A.w("door"), h = A.h("door");
  // the sign never rises into the buttons at the top-left corner (short strips): it slides down over the lintel
  const signTop = Math.max(-26, 30 - (base - h));
  return div().absolute().left(x).top(base - h).w(w).h(h)
    // Exit sign: a small grey stone plaque with "ÇIKIŞ" carved in (dark letters, pale highlight one pixel lower).
    .child(div().absolute().left(w / 2 - 26).top(signTop).w(52).h(19).rounded(7).bg("#8f8a82").border_2().border_color("#5f5a53")
      .flex().items_center().justify_center().text_size(10).font_bold().font_family("Menlo")
      .child(div().absolute().left(6).top(4).size(3).rounded_full().bg("#77726a"))
      .child(div().absolute().left(43).top(11).size(2).rounded_full().bg("#77726a"))
      .child(div().relative()
        .child(div().absolute().left(0).top(1).text_color("#c9c3b8").child(TX.exit))
        .child(div().relative().text_color("#3b3833").child(TX.exit))))
    // Closed: the hide curtain hangs down. Open (someone walking in or out): the curtain is pulled aside and tied
    // back, showing the dark passage; it gives a little sway while it is open.
    .child(open && A.SIZE["door-open"]
      ? A.still(`door-open${day}`, 0, h)
      : A.still(`door${day}`, 0, h))
    .when(lit && Boolean(day) && Boolean(A.SIZE["w-torch"]), (el) => el.child(
      A.still("w-torch", (DOOR_TORCH.cx - (A.SIZE["w-torch"][0] * DOOR_TORCH.k) / 2) * S, DOOR_TORCH.foot * S, S * DOOR_TORCH.k)));
}

// Season garland along the top: shells, bones, beads and leaves on a fibre rope (tile "w-garland").
export function stringLights(W, y) {
  const tw = A.w("w-garland"), th = A.h("w-garland");
  const els = [];
  for (let x = 0; x < W; x += tw) els.push(A.still("w-garland", x, y + th));
  return els;
}

export function banner(W, y, text, bg) {
  return div().absolute().left(W / 2 - 110).top(y).w(220).h(22).rounded(11).bg(bg).flex().items_center().justify_center()
    .text_size(12).font_bold().text_color("#fffaf0").child(text);
}

// A spinning red light over the desk, and the whole room washed red in time.
// The fire alarm (someone blocked for a long time): the room pulses red. (The siren lamp is gone: the alarm bird in
// its cage beside the portrait is the alarm now — see alarmBird, which panics in this state.)
export function alarm(W, H, _x) {
  return [
    div().absolute().left(0).top(0).w(W).h(H).bg("#ff2a2a").map((e) => M.loop(e, "opacity", { from: 0, to: 0.13, period: 900 })),
  ];
}
