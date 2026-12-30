// node art-src/test-motion.mjs — animation policy (motion.js) and that every animation goes through it.
import { MOTION, loop, frames } from "../motion.js";
import { readFileSync, readdirSync, existsSync } from "fs";

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
const here = new URL("..", import.meta.url).pathname;

// 1. the helpers: a fake element records what was asked of it
const el = () => { const e = { calls: [] }; e.loop = (...a) => (e.calls.push(["loop", ...a]), e); e.frames = (...a) => (e.calls.push(["frames", ...a]), e); e.child = (...a) => (e.calls.push(["child", ...a]), e); return e; };
MOTION.reduced = false;
let e = loop(el(), "opacity", { from: 0, to: 1, period: 500 });
ok(e.calls.length === 1 && e.calls[0][0] === "loop", "motion on: loop runs");
e = frames(el(), ["z", "zz"], 900);
ok(e.calls[0][0] === "frames", "motion on: frames cycle");
MOTION.reduced = true;
e = loop(el(), "opacity", { from: 0, to: 1, period: 500 });
ok(e.calls.length === 0, "reduced: no loop (element rests at its base look)");
e = frames(el(), ["z", "zz"], 900);
ok(e.calls.length === 1 && e.calls[0][0] === "child" && e.calls[0][1] === "z", "reduced: frames show the first entry, still");
MOTION.reduced = false;

// 2. nothing animates around the policy: no direct .loop( / .frames( outside motion.js, no gpui-kit prototype patching
for (const f of readdirSync(here).filter((f) => f.endsWith(".js") && f !== "motion.js" && f !== "sprites.js")) {
  const src = readFileSync(here + f, "utf8").replace(/M\.(loop|frames)\(/g, "");
  const direct = [...src.matchAll(/\.(loop|frames)\(/g)].length;
  ok(direct === 0, `${f}: ${direct} animation call(s) bypass motion.js`);
  ok(!/getPrototypeOf|\.prototype\b|__stoneage/.test(src), `${f}: patches a prototype`);
}
// 3. every animated WebP has its still for reduced motion
const assets = here + "assets/";
// (the window views w-window-<k>* are still pictures stored as lossless WebP: they need no still)
const webps = readdirSync(assets).filter((f) => f.endsWith(".webp") && !/^w-window-\d/.test(f));
const missing = webps.filter((f) => !existsSync(`${assets}still/${f.replace(/\.webp$/, ".png")}`));
ok(missing.length === 0, `stills missing for ${missing.slice(0, 5).join(", ")} (run art-src/stills.sh)`);
console.log(fails ? `${fails} failures` : `motion ok (${webps.length} animated sprites have stills)`);
process.exit(fails ? 1 : 0);
