// The #ofis channel log (pure: no gpui, testable with node: art-src/test-irclog.mjs).
// Keeps the last `max` lines. Every line gets a sequence number that only ever grows, so "unread" is "a line
// newer than the last one read" — not "the log's length changed", which stops working once the log is full
// (a new line pushes the oldest out and the length stays the same).
export class IrcLog {
  constructor(max = 150) { this.max = max; this.lines = []; this.seq = 0; this.readSeq = 0; }
  push(line) {
    this.seq += 1;
    this.lines.push({ ...line, seq: this.seq });
    if (this.lines.length > this.max) this.lines = this.lines.slice(-this.max);
    return this.seq;
  }
  get unread() { return this.seq > this.readSeq; }
  markRead() { this.readSeq = this.seq; }
}
