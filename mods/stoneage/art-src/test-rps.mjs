// node art-src/test-rps.mjs — rock-paper-scissors rules (rps.js), seeded.
import { beats, newGame, throwHands, settle, nextChallenger, nextRound, HANDS, WINS_TO_END } from "../rps.js";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
ok(beats("taş", "makas") && beats("makas", "kağıt") && beats("kağıt", "taş"), "taş > makas > kağıt > taş");
ok(!beats("taş", "kağıt") && !beats("taş", "taş"), "losing and tied hands do not beat");
// a tie gives no winner; three ties in a row are settled
{
  const g = newGame("ann", "bob");
  const fixed = (v) => () => v;
  ok(throwHands(g, fixed(0.1)).winner === null && g.ties === 1, "tie: replay");
  throwHands(g, fixed(0.1));
  const r = throwHands(g, fixed(0.1));
  ok(r.winner !== null && beats(r.hands[r.winner], r.hands[1 - r.winner]), "after 3 ties the round is decided, and the hands agree");
}
// every decided throw is consistent with the hands
{
  let seed = 9; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 500; n++) {
    const g = newGame("a", "b"); const r = throwHands(g, rnd);
    if (r.winner === null) ok(r.hands[0] === r.hands[1], "a tie has equal hands");
    else ok(beats(r.hands[r.winner], r.hands[1 - r.winner]), `winner's hand beats the loser's (${r.hands})`);
    ok(r.hands.every((h) => HANDS.includes(h)), "hands are taş / kağıt / makas");
  }
}
// the game: loser leaves, the one got up from the couch comes next, two wins end it
{
  const g = newGame("ann", "bob");
  let s = settle(g, 0);
  ok(!s.over && s.winner === "ann" && s.loser === "bob", "one win: not over");
  const c = nextChallenger(g, { displaced: "cem", bystanders: ["dan"] });
  ok(c === "cem", "the one got up from the couch plays next");
  nextRound(g, c);
  ok(g.players[0] === "ann" && g.players[1] === "cem" && g.phase === "gather" && g.round === 2, "winner stays, challenger takes the loser's place");
  s = settle(g, 0);
  ok(s.over && s.winner === "ann" && g.wins.ann === WINS_TO_END, "two wins: the game ends");
}
{
  const g = newGame("ann", "bob");
  settle(g, 1);                                          // bob wins
  ok(nextChallenger(g, { displaced: null, bystanders: ["bob", "dan"] }) === "dan", "nobody on the couch: the next bystander (not a player)");
  ok(nextChallenger(g, { displaced: null, bystanders: [] }) === null, "nobody left: no challenger (the game ends)");
  nextRound(g, "dan"); settle(g, 1);                     // dan beats bob
  ok(g.wins.dan === 1 && g.wins.bob === 1, "wins are counted per player across rounds");
}
console.log(fails ? `${fails} failures` : "rps ok");
process.exit(fails ? 1 : 0);
