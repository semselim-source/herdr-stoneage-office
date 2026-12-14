// The guests from the future (pure: no gpui, testable with node: art-src/test-visit.mjs).
//
// The Yarıngiller, a family from a space age that never was, land in the wrong millennium now and then: a time portal
// opens against the back wall, a few of them come out, look round the office (each in their own way), say their lines
// and go home through the portal. 🛸 misafir invites them; otherwise they come by themselves every now and then, a
// different few each time. Cosmetic, like all of the office's life: nothing here touches a terminal or an agent.
//   open → tour (each guest goes through their stops, then back to the portal) → close → over
export const OPEN_MS = 1500;       // the portal swings open before anyone comes out
export const CLOSE_MS = 900;
export const STOP_MAX = 16000;     // ms: a stop somebody cannot get to is skipped
export const VISIT_MAX = 150000;   // ms: after this everyone still about is called home
export const GONE_MAX = 30000;     // ms after that: the portal closes regardless
export const CHECK_EVERY = 240000; // ms between chances for a visit of their own accord
export const CHANCE = 0.3;

// speed: times a walker's (they hover, race, shuffle).
export const GUESTS = {
  roket: { speed: 1.25 }, nova: { speed: 1.2 }, piksel: { speed: 1.8 }, dede: { speed: 0.75 }, civata: { speed: 1.05 }, bip: { speed: 1.35 },
};
export const ALL = Object.keys(GUESTS);

// What each does on a visit. to: grill | jar | couch | nest | machines | person | room (an open bit of floor) |
// dash (the far end of the room). do: the animation there. {b}: the coworker standing nearest (person only).
const STOPS = {
  roket: [
    { to: "grill", do: "eat", ms: 6500, bite: true, say: ["bu hap değil... GERÇEK yemek mi?! 🍖", "bizde akşam yemeği tek tuş. bu... çok daha iyi 🍖", "/me ısırıp gözlerini kapatıyor 😍"] },
    { to: "machines", do: "wave", ms: 4500, say: ["bu bilgisayarlar taştan mı? bizimkiler çorbadan 🤯", "buharlı GPU! dedem anlatırdı", "fan sesi yok, mamut sesi var. sessiz sayılır"] },
    { to: "person", do: "wave", ms: 4200, say: ["{b}, 2962'den selam! hâlâ aynı bug'ı konuşuyoruz", "{b}, uçan araban nerede? ...yok mu? yürüyor musunuz?!", "mesaim günde iki saat, {b}. yine de yoruluyorum"] },
    { to: "room", do: "stand", ms: 3500, say: ["çizmelerimin şarjı az, çok kalamayız", "/me yerçekimini ayağıyla yokluyor"] },
  ],
  nova: [
    { to: "jar", do: "photo", ms: 5200, say: ["organik su! doğrudan testiden! 📸", "/me testinin fotoğrafını çekiyor 📸"] },
    { to: "nest", do: "photo", ms: 5200, say: ["gerçek dinozor! müzedekinden daha tombul 📸", "kıpırdama Dino, tarihe geçiyorsun 📸"] },
    { to: "person", do: "photo", ms: 5200, say: ["{b}, gülümse! torununun torunu görecek 📸", "{b}, o kürk hangi marka? bayıldım 📸"] },
    { to: "couch", do: "wave", ms: 4200, say: ["kanepe de post da harika, hepsini istiyorum", "bu kanepe yerçekimiyle çalışıyor, ne şık!"] },
  ],
  piksel: [
    { to: "dash", do: "cheer", ms: 2600, say: ["YARIŞALIM! 🏁", "bu koridor tam yarış pisti! 🏁"] },
    { to: "dash", do: "cheer", ms: 2600, say: ["yeni rekor! 🏆", "Tosbi'yi de geçtim! 🏆"] },
    { to: "nest", do: "wave", ms: 4200, say: ["DİNO! binebilir miyim? lütfen lütfen 🦕", "ödevim 'taş devri'ydi, en iyi notu alacağım"] },
    { to: "person", do: "wave", ms: 4200, say: ["{b}, wi-fi şifreniz ne? ...'ugh' mu?", "{b}, klavyen taş mı? tuşa basınca parmağın acımıyor mu?"] },
  ],
  dede: [
    { to: "couch", do: "nap", ms: 11000, say: ["beş dakika gözümü dinlendireyim... 💤", "/me ayakta uyuyakalıyor 💤"] },
    { to: "person", do: "wave", ms: 4600, say: ["{b}, ben senin yaşındayken... hâlâ senden küçüktüm 🤔", "{b}, sana bir sır: gelecekte de toplantı çok"] },
    { to: "jar", do: "wave", ms: 4600, say: ["ah, bu testi! evdeki antikanın yenisi", "/me bastonunu kaldırıp yıldızları gösteriyor ✨"] },
  ],
  civata: [
    { to: "person", do: "serve", ms: 4800, say: ["{b} efendim, çayınız. 900 yıl demlendi ☕", "çay servisi, {b} efendim. taş bardak bulamadım ☕"] },
    { to: "machines", do: "glitch", ms: 4600, say: ["bzzt! kuzenlerim... TAŞTAN?! 💥", "HATA 404: bulut bulunamadı. ...ne güzel 💥"] },
    { to: "room", do: "wave", ms: 4200, say: ["emrinize amadeyim 🎩", "yerlerde kırıntı var. Tosbi meslektaşıma saygılar 🎩"] },
  ],
  bip: [
    { to: "nest", do: "wave", ms: 4200, say: ["bip! bip! 💜", "/me üç gözüyle birden Dino'ya bakıyor 👀👁"] },
    { to: "room", do: "nap", ms: 8000, say: ["bii... zzz 💤"] },
    { to: "person", do: "wave", ms: 3600, say: ["bip? 💜", "/me {b} için sevinçle zıplıyor"] },
    { to: "grill", do: "wave", ms: 3600, say: ["BİP! 🍖", "/me mangalın kokusuna doğru antenlerini dikiyor"] },
  ],
};

// What the office says when the portal opens, and one answer while they are about.
const GASP = { sef: ["herkes sakin olsun. ...o parlayan şey NE?!", "duvara delik açan kim? sprint planında yoktu bu"], kodcu: ["bunu ben yapmadım. bu sefer gerçekten.", "harika. şimdi de uzaylılar."],
  yerli: ["aaa misafir! hoş geldiniz! 🌿", "çok güzel parlıyor! ✨"], kaya: ["DÜŞMAN MI?! ...yemek getirdiler mi?", "BALTAM! ...a, misafirmiş"], cakil: ["gökten değil, duvardan geldiler... ne şiirsel", "zaman da bir mağaraymış demek..."] };
const ANSWER = { sef: ["misafir başımızın tacı, buyurun", "gelecekte hâlâ YAML var mı? ...yok, söylemeyin"], kodcu: ["hıh. benim kodum 900 yıl sonra da çalışır.", "o uçan şey kaç fps?"],
  yerli: ["yine gelin! et de var, su da! 😊", "sizde de her şey yerel mi?"], kaya: ["UÇAN ÇİZME İSTİYORUM!", "et hapı mı?! çok üzücü."], cakil: ["gelecekte şiir var mı?", "parlaklar... ama üşümüyorlar mı?"] };
const HELLO = { roket: ["2962'ye hoş gel... bir dakika. burası orası değil 🚀", "Cıvata, yine yanlış bin yıla saptık! 🚀"], nova: ["ay ne şirin! bakın, el yapımı mağara! 💙", "mola verdik canım, iki dakika bakıp çıkarız 💙"],
  piksel: ["OHA! gerçek taş devri! 🤩", "ben önde gidiyorum! 🤩"], dede: ["burayı hatırlıyorum... çocukluğum gibi kokuyor", "bastonumu tutun, iniyoruz"],
  civata: ["bip-bop. tarih: öğleden önce, bin yıl: belirsiz 🤖", "ayaklarınızı silin lütfen. portal yeni cilalandı 🤖"], bip: ["bip? 👁👁👁", "BİP! 💜"] };
const BYE = { roket: ["çizmelerin şarjı bitiyor, gidelim! görüşürüz! 👋"], nova: ["bayıldık! fotoğrafları 2962'de basarız 👋"], piksel: ["beş dakika daha... offf, peki 👋"],
  dede: ["hadi bakalım, akşam çorbası soğumasın 👋"], civata: ["iyi günler dilerim. portal bahşişi dahil değildir 🎩"], bip: ["biiip 👋"] };

const pick = (list, rnd) => list[Math.floor(rnd() * list.length) % list.length];
const shuffle = (list, rnd) => list.map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);

// Who comes: `n` of the family, those who have not been here longest first (seen: who -> time).
export const pickGuests = (n, seen = {}, rnd = Math.random) => shuffle(ALL, rnd).sort((a, b) => (seen[a] ?? 0) - (seen[b] ?? 0)).slice(0, n);

export function newVisit(who, now, rnd = Math.random) {
  const guests = {};
  for (const w of who) {
    // three or four stops, never the same twice (Piksel's two dashes belong together: there and back)
    const dash = STOPS[w].filter((s) => s.to === "dash"), rest = shuffle(STOPS[w].filter((s) => s.to !== "dash"), rnd);
    const stops = [...dash, ...rest.slice(0, dash.length ? 2 : 3 + Math.floor(rnd() * 2))].map((s) => ({ ...s, line: pick(s.say, rnd) }));
    guests[w] = { stops, i: 0, began: 0, there: 0, out: false };
  }
  return { start: now, phase: "open", guests, closeAt: 0 };
}

// The stop a guest is at or on the way to; null: going home.
export const stopOf = (v, w, now) => (now - v.start > VISIT_MAX ? null : v.guests[w].stops[v.guests[w].i] ?? null);

// Moves one guest on. there: standing at the stop now. Returns "arrived" the moment they get there, "next" when the
// stop is over (or was out of reach for too long), else null.
export function stepGuest(v, w, there, now) {
  const s = v.guests[w], stop = stopOf(v, w, now);
  if (!stop) return null;
  s.began ||= now;
  if (there && !s.there) { s.there = now; return "arrived"; }
  if (s.there ? now - s.there >= stop.ms : now - s.began >= STOP_MAX) { s.i++; s.began = 0; s.there = 0; return "next"; }
  return null;
}

export function nextPhase(v, now) {
  if (v.phase === "open" && now - v.start >= OPEN_MS) return "tour";
  if (v.phase === "tour" && (Object.values(v.guests).every((s) => s.out) || now - v.start >= VISIT_MAX + GONE_MAX)) return "close";
  if (v.phase === "close" && now - v.closeAt >= CLOSE_MS) return "over";
  return v.phase;
}

export const gasp = (present, rnd = Math.random) => { const k = shuffle(present.filter((p) => GASP[p]), rnd)[0]; return k ? [{ who: k, text: pick(GASP[k], rnd), delay: 500 }] : []; };
export const answer = (who, rnd = Math.random) => (ANSWER[who] ? [{ who, text: pick(ANSWER[who], rnd), delay: 2600 }] : []);
export const hello = (w, rnd = Math.random) => pick(HELLO[w], rnd);
export const bye = (w, rnd = Math.random) => pick(BYE[w], rnd);

// Where the portal stands: the widest free stretch of back wall in [x0, x1], between the pieces that touch the wall
// side of the corridor (rects: nav.js footprints, already grown by a walker's half-width). prefer: [a, b], taken
// first when it has a wide enough stretch. Returns the portal's middle, or null where no stretch is `need` wide.
export function portalX(rects, wallY, x0, x1, need, prefer) {
  const find = (a, b) => {
    const busy = rects.filter((r) => r.y0 <= wallY && r.x1 > a && r.x0 < b).sort((p, q) => p.x0 - q.x0);
    let x = a, best = null;
    for (const r of [...busy, { x0: b, x1: b }]) {
      if (r.x0 - x >= need && (!best || r.x0 - x > best.w)) best = { w: r.x0 - x, x: (x + r.x0) / 2 };
      x = Math.max(x, r.x1);
    }
    return best?.x ?? null;
  };
  return (prefer ? find(...prefer) : null) ?? find(x0, x1);
}
