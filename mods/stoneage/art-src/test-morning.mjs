// node art-src/test-morning.mjs — the morning check's run, as the office reads it (morning.js)
import { morningRun } from "../morning.js";
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log("FAIL", msg); } };
// shapes as Orca returned them on 2026-12-10…13 (screen text trimmed)
const failed = { runNumber: 4, status: "completed", scheduledFor: 1797134400000, outputSnapshot: { format: "plain_text", content:
  "Sakru morning backup check      New session                   • New session                   +\n" +
  "  ┃                                                                       ┃  Session failed                       x  ┃\n" +
  "  ┃  SAKRU morning check, read-only. Run exactly these two commands and nothing else: sh scripts/backup-status.sh ; sh        ┃\n" +
  "  ┃  scripts/lab-pulse.sh . Then answer in Turkish, max 8 lines: (1) yedekler TENGRI/TULPAR OK mi; (    Model unavailable: opencode/big-pick\n" +
  "  ┃  or any other command.\n  ┃  Error: Model unavailable: opencode/big-pickle\n  ┃  Build · big-pickle (unavailable) opencode\n" +
  "╹▀▀▀▀▀▀▀▀▀▀▀\n ~/SAKRU-AI-LAB:main      shift+tab agents  ctrl+p commands    ~/SAKRU-AI-LAB:main\n" } };
const good = { runNumber: 1, status: "completed", scheduledFor: 1796875200000, outputSnapshot: { format: "plain_text", content:
  "TENGRI: yedekleme OK, son yedek 16.9 saat önce.\nTULPAR: yedekleme OK, son yedek 16.7 saat önce.\nModel TENGRI makinesinde yüklü.\n" } };
const f = morningRun(failed);
ok(f && f.ok === false && f.error === "Model unavailable: opencode/big-pickle" && f.at === 1797134400000, `failed run: ${JSON.stringify(f)}`);
const g = morningRun(good);
ok(g.ok && g.lines.length === 3 && g.lines[0].startsWith("TENGRI: yedekleme OK"), `good run: ${JSON.stringify(g)}`);
ok(morningRun(null) === null, "no run");
ok(morningRun({ status: "running", outputSnapshot: { content: "x" } }).ok === false, "not finished");
ok(morningRun({ status: "completed", outputSnapshot: { content: "" } }).error === "no output", "empty");
console.log(fails ? `${fails} failures` : "morning ok");
process.exit(fails ? 1 : 0);
