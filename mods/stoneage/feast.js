// The feast button (pure: no gpui, testable with node: art-src/test-feast.mjs).
//
// 🍖 şölen: everyone comes to the grill — every agent in the office leaves their desk, and every member of the cast
// who has no agent right now walks in through the door as a guest. They stand in a ring round the grill and eat the
// roast to the bone, then the guests leave through the door and the agents go back to what they were doing.
//   gather → eat (once everyone is there, or after GATHER_MAX) → leave (once only bones are left) → over
export const GATHER_MAX = 10000;   // ms: start eating even if somebody is still on the way
export const BITE_EVERY = 4000;    // ms between bites while eating (three bites finish a roast)
export const LEAVE_MAX = 30000;    // ms: guests still not out by then are let go

export function newFeast(cast, present, now) {
  const here = new Set(present);
  return { start: now, guests: cast.filter((w) => !here.has(w)), phase: "gather", lastBite: 0, leaveAt: 0 };
}

// n places on an ellipse round (cx, cy), half-axes rx / ry, starting at the front left; everyone faces the middle.
export function ring(n, cx, cy, rx, ry) {
  return Array.from({ length: n }, (_, k) => {
    const ang = Math.PI * 0.75 + (2 * Math.PI * k) / Math.max(1, n);
    const x = cx + Math.cos(ang) * rx, y = cy + Math.sin(ang) * ry;
    return { x, y, face: x < cx ? 1 : -1 };
  });
}

// n places on the front half of that ellipse, left to right: for a grill against the wall, with nobody behind it.
export function arc(n, cx, cy, rx, ry) {
  return Array.from({ length: n }, (_, k) => {
    const ang = Math.PI * (1 - (n > 1 ? k / (n - 1) : 0.25));
    const x = cx + Math.cos(ang) * rx, y = cy + Math.sin(ang) * ry;
    return { x, y, face: x < cx ? 1 : -1 };
  });
}

// The next phase. s: { now, allThere, stage (grill), guestsOut }.
export function nextPhase(f, s) {
  if (f.phase === "gather" && (s.allThere || s.now - f.start >= GATHER_MAX)) return "eat";
  if (f.phase === "eat" && s.stage !== "cooked") return "leave";
  if (f.phase === "leave" && (s.guestsOut || s.now - f.leaveAt >= LEAVE_MAX)) return "over";
  return f.phase;
}

// Whether to take a bite now (eating, meat still on, BITE_EVERY since the last one).
export const biteDue = (f, s) => f.phase === "eat" && s.stage === "cooked" && s.now - f.lastBite >= BITE_EVERY;
