// Rock-paper-scissors among idle cave people (pure: no gpui, testable with node: art-src/test-rps.mjs).
//
// Two idlers play in front of the water jar. Each round: a count ("taş… kağıt… MAKAS!"), both show a hand, a tie is
// played again. The loser sulks off to the couch, gets someone sitting there up and takes their place; the one
// who got up comes over and plays the winner. Whoever reaches two wins ends the game. main.js does the walking and
// the timing; this file decides who plays, who won, who comes next and when it is over.
export const HANDS = ["taş", "kağıt", "makas"];
export const EMOJI = { taş: "🪨", kağıt: "📄", makas: "✂️" };
export const WINS_TO_END = 2;
export const MAX_TIES = 3; // after this many ties in a row the round is settled by a coin toss

// a beats b?
export const beats = (a, b) => (a === "taş" && b === "makas") || (a === "makas" && b === "kağıt") || (a === "kağıt" && b === "taş");

export function newGame(a, b) {
  return { players: [a, b], wins: { [a]: 0, [b]: 0 }, ties: 0, phase: "gather", round: 1, loser: null, winner: null };
}

// One throw. rnd: () => [0, 1). Returns { hands: [handA, handB], winner: index 0 | 1 | null (tie) }.
export function throwHands(game, rnd) {
  const h = [HANDS[Math.floor(rnd() * 3) % 3], HANDS[Math.floor(rnd() * 3) % 3]];
  if (h[0] === h[1]) {
    game.ties += 1;
    if (game.ties < MAX_TIES) return { hands: h, winner: null };
    // a coin toss settles a long run of ties (the second hand changes to lose or win)
    const w = rnd() < 0.5 ? 0 : 1;
    const other = HANDS.find((x) => (w === 0 ? beats(h[0], x) : beats(x, h[0])));
    h[1] = other;
    return { hands: h, winner: w };
  }
  return { hands: h, winner: beats(h[0], h[1]) ? 0 : 1 };
}

// Record a decided round. Returns { over, winner, loser }: over when the winner has WINS_TO_END wins.
export function settle(game, winnerIdx) {
  const winner = game.players[winnerIdx], loser = game.players[1 - winnerIdx];
  game.wins[winner] = (game.wins[winner] ?? 0) + 1;
  game.ties = 0;
  game.winner = winner; game.loser = loser;
  return { over: game.wins[winner] >= WINS_TO_END, winner, loser };
}

// Who plays the winner next: whoever the loser got up from the couch, else the longest-idle bystander who is not
// already in this game's current pair, else nobody (the game ends).
export function nextChallenger(game, { displaced = null, bystanders = [] }) {
  if (displaced && !game.players.includes(displaced)) return displaced;
  return bystanders.find((x) => !game.players.includes(x)) ?? null;
}

// The winner stays; the challenger takes the loser's place in the pair.
export function nextRound(game, challenger) {
  game.players = [game.winner, challenger];
  game.wins[challenger] ??= 0;
  game.round += 1;
  game.phase = "gather";
  game.loser = null;
  return game;
}
