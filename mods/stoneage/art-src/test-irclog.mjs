// node art-src/test-irclog.mjs — the channel log's unread indicator, including past the 150-line cap.
import { IrcLog } from "../irclog.js";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
const L = new IrcLog(150);
ok(!L.unread, "empty log: nothing unread");
L.push({ text: "a" });
ok(L.unread, "a new line is unread");
L.markRead();
ok(!L.unread, "read after opening");
for (let i = 0; i < 200; i++) L.push({ text: `m${i}` });
ok(L.lines.length === 150, "the log keeps the last 150 lines");
L.markRead();
ok(!L.unread, "full log, all read");
L.push({ text: "after full" });                         // the review case: the length stays 150
ok(L.lines.length === 150 && L.unread, "full log: a new line still shows as unread");
L.markRead();
for (let i = 0; i < 3; i++) { L.push({ text: `x${i}` }); ok(L.unread, `full log: new line ${i} unread`); L.markRead(); ok(!L.unread, "and read again"); }
ok(L.lines[L.lines.length - 1].seq > L.lines[0].seq && L.lines[L.lines.length - 1].text === "x2", "lines keep their order and sequence");
console.log(fails ? `${fails} failures` : "irclog ok");
process.exit(fails ? 1 : 0);
