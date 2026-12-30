#!/usr/bin/env python3
"""Benchmark the office in the live window (main.js is restored afterwards).

Usage: python3 art-src/bench.py <out-prefix> [desks] [quality]

Patches main.js for ~40 s so the office times every render and every A* plan(); after 35 s it draws one
line of stats over the office ("BENCH render n=… avg=… p95=… max=… | plan …"). Meanwhile the app's CPU %
(ps, 7 samples 5 s apart) and RSS are recorded. Writes <out>.png (window) and <out>-text.png (the stats
line). (A mod cannot write files from render, so the numbers come back through the screen.)
"""
import os, signal, subprocess, sys, time, shutil

out = sys.argv[1]
desks = sys.argv[2] if len(sys.argv) > 2 else "0"
qual = sys.argv[3] if len(sys.argv) > 3 else "balanced"
M = os.path.expanduser("~/.config/herdr-app/mods/stoneage/main.js")
# the same guard as the shell QA scripts (qa-guard.sh): one run at a time, a backup outside /tmp that a later run
# (or `bash art-src/qa-guard.sh`) restores if this one is killed outright, and a restore on Ctrl+C / TERM / HUP
QA_DIR = os.path.expanduser("~/.cache/stoneage-qa"); BAK = os.path.join(QA_DIR, "main.js.bak"); LOCK = os.path.join(QA_DIR, "lock")
os.makedirs(QA_DIR, exist_ok=True)
for _ in range(120):
    try: os.mkdir(LOCK); break
    except FileExistsError:
        try: pid = int(open(LOCK + ".pid").read()); os.kill(pid, 0)
        except (OSError, ValueError): shutil.rmtree(LOCK, ignore_errors=True); continue
        time.sleep(1)
else: sys.exit("another QA run holds the lock; nothing changed")
open(LOCK + ".pid", "w").write(str(os.getpid()))
if os.path.exists(BAK):
    shutil.copy(BAK, M); os.remove(BAK); print("restored main.js from an interrupted run", file=sys.stderr)
orig = open(M).read()
if "TEMP-" in orig:
    os.rmdir(LOCK); sys.exit("main.js has TEMP- lines from an earlier run; not benchmarking a patched file")
open(BAK, "w").write(orig)
def _stop(sig, frame): raise SystemExit(128 + sig)   # TERM / HUP behave like Ctrl+C: the finally below restores
signal.signal(signal.SIGTERM, _stop); signal.signal(signal.SIGHUP, _stop)

RENDER = "    try { return this.renderOffice(cx); } finally { U.MOTION.reduced = false; }"
TIMED = """    if (!this.__bw) { this.__bw = 1; for (const k of ["geometry", "buildFloor"]) { const f = this[k].bind(this); this[k] = (...a) => { const t = performance.now(); const r = f(...a); (this.gfMs ??= []).push(performance.now() - t); return r; }; } } // TEMP-BN
    const t0 = performance.now(); // TEMP-BN
    let el; try { el = this.renderOffice(cx); } finally { U.MOTION.reduced = false; }
    const b = (this.bench ??= { r: [], t0: Date.now(), out: null });
    if (!b.out) {
      b.r.push(performance.now() - t0);
      if (b.r.length === 1) b.tick = cx.timer.every(3000, (cx) => cx.notify()); // a steady minimum of renders, and one after the window
      if (Date.now() - b.t0 > 35000) {
        const st = (a) => { const v = [...a].sort((x, y) => x - y); const avg = v.reduce((x, y) => x + y, 0) / Math.max(1, v.length);
          return `n=${v.length} avg=${avg.toFixed(2)} p95=${(v[Math.floor(v.length * 0.95)] ?? 0).toFixed(2)} max=${(v[v.length - 1] ?? 0).toFixed(2)}`; };
        b.out = `BENCH render ${st(b.r)} | geo+floor ${st(this.gfMs ?? [])} | plan ${st(this.planMs ?? [])}`;
      }
    }
    const line = b.out ?? `bench ${b.r.length} renders, ${((Date.now() - b.t0) / 1000).toFixed(0)} s`;
    return div().size_full().relative().child(el).child(div().absolute().left(420).top(30).bg("#000").text_color("#fff").text_size(16).child(line)); // TEMP-BN"""
FLOOR = "    return F;\n  }"
FLOOR_T = """    const _plan = F.plan.bind(F); F.plan = (...a) => { const t = performance.now(); const r = _plan(...a); (this.planMs ??= []).push(performance.now() - t); return r; }; // TEMP-BN
    return F;
  }"""

s = orig
for a, b in [(RENDER, TIMED), (FLOOR, FLOOR_T),
             ("const deskCount = Math.max(MIN_DESKS, here.length,", f"const deskCount = Math.max({desks}, MIN_DESKS, here.length,"),
             ('U.QUALITY.mode = ["low", "balanced", "high"].includes(shared("stoneage.quality")) ? shared("stoneage.quality") : "balanced";',
              f'U.QUALITY.mode = "{qual}"; // TEMP-BN')]:
    if s.count(a) != 1:
        sys.exit(f"patch target not found once: {a[:60]}")
    s = s.replace(a, b, 1)

pid = subprocess.run(["pgrep", "-f", "Herdr.app/Contents/MacOS/Herdr"], capture_output=True, text=True).stdout.split()[0]
try:
    time.sleep(8)                     # let a reload from a previous run settle first
    open(M, "w").write(s)
    time.sleep(3)
    cpu = []
    for _ in range(7):
        cpu.append(float(subprocess.run(["ps", "-o", "%cpu=", "-p", pid], capture_output=True, text=True).stdout or 0))
        time.sleep(5)
    rss = int(subprocess.run(["ps", "-o", "rss=", "-p", pid], capture_output=True, text=True).stdout) // 1024
    time.sleep(7)
    subprocess.run(["herdr-app", "shot", out + ".png"], capture_output=True)
finally:
    open(M, "w").write(orig)
    for p in (BAK, LOCK + ".pid"):
        if os.path.exists(p): os.remove(p)
    shutil.rmtree(LOCK, ignore_errors=True)
subprocess.run(["magick", out + ".png", "-crop", "3000x200+300+60", "+repage", out + "-text.png"])
print(f"desks={desks} quality={qual} appCpuPct={sum(cpu) / len(cpu):.1f} appRssMB={rss} stats: {out}-text.png")
