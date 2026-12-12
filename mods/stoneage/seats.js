// Seat reservations (pure: no gpui, testable with node: art-src/test-seats.mjs).
//
// A seat is any interaction anchor inside a piece of furniture (a desk chair, a place on the couch, a stool).
// A walker claims its seat BEFORE it sets off; while someone else holds it the walker waits instead of walking
// there (two people never head for, or sit on, the same seat). A walker holds at most one seat: claiming another,
// or walking anywhere that is not a seat, releases it. Holders that have left the scene are pruned.
export const seatId = (x, y) => `${Math.round(x)},${Math.round(y)}`;

export class Seats {
  constructor() { this.byId = new Map(); this.byWho = new Map(); }
  holder(id) { return this.byId.get(id) ?? null; }
  // true when `who` holds `id` afterwards (it was free, or already theirs); false when somebody else holds it
  claim(id, who) {
    const h = this.byId.get(id);
    if (h != null && h !== who) return false;
    this.release(who);
    this.byId.set(id, who); this.byWho.set(who, id);
    return true;
  }
  release(who) {
    const id = this.byWho.get(who);
    if (id == null) return;
    this.byWho.delete(who);
    if (this.byId.get(id) === who) this.byId.delete(id);
  }
  // drop the claims of everyone not in `alive`
  prune(alive) {
    const keep = new Set(alive);
    for (const who of [...this.byWho.keys()]) if (!keep.has(who)) this.release(who);
  }
  get size() { return this.byId.size; }
}
