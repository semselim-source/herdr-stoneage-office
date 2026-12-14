// Office banter for the Stone Age office: an mIRC-style #ofis channel the coworkers chat in.
// Everything here is cosmetic: pre-written lines picked by mood and by what the agents are really doing.
// No model writes these lines (no tokens spent), and nothing here can touch a terminal, an agent or a file:
// the "sabotage" is a running gag that always fails in the chat and never happens anywhere else.

// Who is who: IRC nick, mode by seniority (@ op, % half-op, + voice: by seniority), nick color, temperament.
export const PEOPLE = {
  patron: { nick: "Patron", mode: "~", color: "#a3161d", mood: "yeni yönetici: işi böler, dağıtır, teslimde kontrol eder; kravatıyla gurur duyar" },
  sef: { nick: "Şef", mode: "@", color: "#c0392b", mood: "sakin lider, baba esprileri yapar, biraz kendini beğenmiş" },
  kodcu: { nick: "Kodcu", mode: "%", color: "#2c3e9e", mood: "huysuz mükemmeliyetçi, Şef'i kıskanır, sabote etmeye çalışır (hep başarısız)" },
  yerli: { nick: "Yerli", mode: "+", color: "#1e8449", mood: "sevimli ve neşeli, yerel olmakla övünür (bulut yok, fatura yok)" },
  kaya: { nick: "Kaya", mode: "+", color: "#b9770e", mood: "gürültücü, hep aç, çabuk sinirlenip çabuk geçer" },
  cakil: { nick: "Çakıl", mode: "+", color: "#7d3c98", mood: "hüzünlü şair, iç çeker, mağara duvarına şiir yazar" },
  courier: { nick: "Kurye", mode: "", color: "#566573", mood: "aceleci, hep yolda" },
  cat: { nick: "Dino", mode: "", color: "#16a085", mood: "dinozor yavrusu" },
  mammoth: { nick: "Tüylü", mode: "", color: "#d35400", mood: "mamut yavrusu" },
  baby: { nick: "Kıvılcım", mode: "", color: "#e67e22", mood: "bebek" },
  tortoise: { nick: "Tosbi", mode: "", color: "#6b8e23", mood: "temizlikçi kaplumbağa" },
  bird: { nick: "Pteri", mode: "", color: "#c0392b", mood: "pterodaktil" },
  grill: { nick: "Mangal", mode: "", color: "#a04000", mood: "mangal" },
};

// Lines: "text" is said by the speaker; "/me text" is an action. {b} is the other person, {a} the speaker.
const IDLE = {
  patron: [
    "toplantı yok. bunu bir taşa yazsaydınız olurdu zaten 🪨",
    "{b}, elindeki iş nasıl gidiyor? acele yok. bugün bitsin.",
    "/me kravatını düzeltip kanbana bakıyor 👔",
    "büyük işi küçük taşlara bölün, herkes birini taşısın",
    "/me gözlüğünü silip rapora bir daha bakıyor 👓",
    "önce test, sonra mangal. bu sırayla 🍖",
  ],
  sef: [
    "bugün kimse prod'a dokunmasın, taşlar daha soğumadı",
    "neden mağara adamları hiç test yazmaz? çünkü her şey zaten taş gibi sağlam 🪨",
    "{b}, şu commit mesajın 'düzelttim' mi yazıyor yine?",
    "/me sakalını sıvazlayıp kanbanı süzüyor",
    "ateşi ben bulmadım ama logları ben okuyorum",
  ],
  kodcu: [
    "bu kod kimin? ... ah, {b}. tabii ki.",
    "/me {b} bakmıyorken taş klavyedeki tuşları alfabetik diziyor, sessizce",
    "Şef her şeyi bitiriyor, ben bitirince kimse görmüyor 😤",
    "noktalı virgül koymayanlarla aynı mağarada çalışmak zorunda mıyım",
    "/me homurdanıyor",
    "tab mı boşluk mu? taş. her zaman taş.",
  ],
  yerli: [
    "ben yerelim, internet kesilse de buradayım 🌿",
    "{b}! kahve içelim mi? yani... su. kahve henüz icat edilmedi",
    "bugün çok güzel bir gün ☀️",
    "/me {b} için kocaman bir sarılma yolluyor 🤗",
    "faturam yok, bulutum yok, mutluyum",
  ],
  kaya: [
    "acıktım. kimse acıkmadı mı? ben acıktım.",
    "/me mangala bakıp derin derin iç çekiyor",
    "{b}, o elindeki but mu?! ... ah, taş. hayal kırıklığı.",
    "BİRİ BENİM BALTAMI MI ALDI?! ... ah kemerimdeymiş. pardon.",
    "şölen ne zaman? soruyorum sadece. merak.",
  ],
  cakil: [
    "/me iç çekerek duvara bir şiir kazıyor",
    "her deploy bir veda gibi...",
    "yağmur yağıyor mağaranın ağzına, ben de bug'lara ağlıyorum",
    "{b}, sence taşların da bir hikâyesi var mı?",
    "bugün kimse beni anlamıyor. dün de anlamamıştı.",
  ],
};

const REPLY = {
  patron: ["not aldım {b}, sırada", "/me {b} için başparmağını kaldırıyor 👍", "{b}, bunu iş kartına yaz", "güzel fikir {b}, küçük başlayalım"],
  sef: ["haha, iyiymiş {b}", "{b}, odaklan lütfen 🙂", "not aldım {b}", "/me {b} için baba gülümsemesi takınıyor"],
  kodcu: ["ehh.", "{b}, bu espri derlenmiyor.", "/me gözlerini deviriyor", "kimse sana sormadı {b}", "...tamam bu biraz komikti. biraz."],
  yerli: ["😄😄", "{b} çok tatlısın!", "/me alkışlıyor", "aynen öyle!", "hihi"],
  kaya: ["HAHAHA", "{b} iyi dedin! acıktırdın ama", "/me kahkahadan mangala çarpıyor", "ne dedin? yemekten mi bahsettin?"],
  cakil: ["...belki de.", "{b}, bu bana bir şiir ilham etti", "/me hafifçe gülümsüyor, sonra yine hüzünleniyor", "hayat da böyle {b}"],
};

const DONE = {
  patron: ["kontrol ettim, teslim edildi ✅", "iş tamam. kravat gevşetildi 👔"],
  sef: ["iş bitti. alkış kabul ediyorum 👏", "bir görev daha taşa kazındı ✅"],
  kodcu: ["bitti. ve hatasız. kimse fark etmeyecek tabii.", "/me bitirip kollarını kavuşturuyor"],
  yerli: ["bitirdiiim! 🎉", "yerelde bitti, sıfır kuruş! 🌿"],
  kaya: ["BİTTİ! şimdi yemek!", "/me baltasını havaya kaldırıyor"],
  cakil: ["bitti... ama içimde bir boşluk var", "/me bitirip pencereden vadiye bakıyor"],
};

const BLOCKED = {
  patron: ["büyük patron, bu karar sende 🙏", "onayın olmadan adım atmam, bekliyorum"],
  sef: ["büyük patron, bir onay lazım 🙏", "burada bir karar senin, ben bekliyorum"],
  kodcu: ["beni bekletiyorlar. YİNE.", "onay bekliyorum. sabırla. çok sabırla. 😤"],
  yerli: ["biraz takıldım, yardım eder misin? 🥺", "beklerken çiçekleri suluyorum"],
  kaya: ["NEDEN BEKLİYORUM?! ... tamam sakinim. bekliyorum.", "/me masaya yumruk vuruyor, sonra taşı okşayıp özür diliyor"],
  cakil: ["bekleyiş... en uzun şiir", "/me pencerede onay bekliyor"],
};

// Someone else is stuck or finished: a coworker comments (the jealous one sometimes "sabotages").
const TEASE_BLOCKED = ["{b} yine takılmış 😅", "{b}, istersen yardım edeyim?", "/me {b} için bir destek taşı uzatıyor"];
const PRAISE_DONE = ["helal {b}! 👏", "{b} yine yaptı!", "/me {b} için davul çalıyor 🥁"];
// The jealous one's pranks, each with the victim's answer: they always get caught, and only in the chat.
const JEALOUS = [
  ["/me {b} bakmıyorken masasına sessizce çamur sürüyor", "/me çamuru silip Kodcu'ya uzun uzun bakıyor 😑"],
  ["/me {b} bakmıyorken taş klavyedeki Enter tuşunu söküp saklıyor", "Kodcu, Enter tuşumu geri ver. hemen."],
  ["/me {b} bakmıyorken tablete 'bunu ben yaptım' kazımaya çalışıyor... taş çok sert", "Kodcu... yine mi? kıskançlık sana yakışmıyor 🙂"],
];
const FOILED_KODCU = ["...ben bir şey yapmadım.", "/me ıslık çalarak uzaklaşıyor", "kanıtın var mı?! ... tamam vardı."];

const ANIMALS = {
  cat: ["rawr!", "/me kuyruğunu sallıyor", "/me masadan masaya atlıyor 🦕"],
  mammoth: ["pfrrrt 🎺", "/me hortumunu sallıyor", "/me kanepenin yanında esniyor"],
  baby: ["agu! 👶", "/me çıngırağı sallıyor", "baba! mama!"],
};

const pick = (list, r = Math.random()) => list[Math.floor(r * list.length) % list.length];
const fill = (text, a, b) => text.replaceAll("{a}", PEOPLE[a]?.nick ?? a).replaceAll("{b}", PEOPLE[b]?.nick ?? b);

// A short scene between the coworkers in the office now. `present`: character keys that are in (agents);
// `idle`: those not working. Returns [{ who, text, delay }] (delay: ms after the previous line).
export function scene(present, idle) {
  const people = present.filter((k) => IDLE[k]);
  if (!people.length) return [];
  const bored = idle.filter((k) => IDLE[k]);
  const a = pick(bored.length ? bored : people);
  const others = people.filter((k) => k !== a);
  const b = others.length ? pick(others) : null;
  const out = [];
  // The jealous one tries something now and then, and gets caught.
  if (a === "kodcu" && b && Math.random() < 0.3) {
    const [prank, caught] = pick(JEALOUS);
    out.push({ who: "kodcu", text: fill(prank, "kodcu", b), delay: 0 });
    out.push({ who: b, text: fill(caught, b, "kodcu"), delay: 3500 });
    out.push({ who: "kodcu", text: pick(FOILED_KODCU), delay: 3500 });
    return out;
  }
  const line = pick(IDLE[a]);
  const target = line.includes("{b}") ? (b ?? null) : b;
  if (line.includes("{b}") && !target) return [{ who: a, text: fill(pick(IDLE[a].filter((l) => !l.includes("{b}"))), a, a), delay: 0 }];
  out.push({ who: a, text: fill(line, a, target ?? a), delay: 0 });
  if (target && REPLY[target] && Math.random() < 0.85) out.push({ who: target, text: fill(pick(REPLY[target]), target, a), delay: 3800 });
  if (target && Math.random() < 0.35) out.push({ who: a, text: fill(pick(REPLY[a]), a, target), delay: 3800 });
  return out;
}

// What someone says when their real status changes, plus maybe a coworker's comment.
export function react(who, status, present) {
  const pool = status === "done" ? DONE : status === "blocked" ? BLOCKED : null;
  if (!pool?.[who]) return [];
  const out = [{ who, text: fill(pick(pool[who]), who, who), delay: 0 }];
  const others = present.filter((k) => k !== who && IDLE[k]);
  if (others.length && Math.random() < 0.7) {
    const c = pick(others);
    if (status === "done" && c === "kodcu" && Math.random() < 0.6) out.push({ who: c, text: "hıh. şanslıydı.", delay: 3200 });
    else out.push({ who: c, text: fill(pick(status === "done" ? PRAISE_DONE : TEASE_BLOCKED), c, who), delay: 3200 });
  }
  return out;
}

export const animal = (kind) => (ANIMALS[kind] ? [{ who: kind, text: pick(ANIMALS[kind]), delay: 0 }] : []);
export const joinLine = (who) => ({ who: null, text: `*** ${PEOPLE[who]?.nick ?? who} #ofis kanalına katıldı`, kind: "join" });
export const partLine = (who) => ({ who: null, text: `*** ${PEOPLE[who]?.nick ?? who} kanaldan ayrıldı (kutusunu alıp çıktı 📦)`, kind: "part" });

// Real Orca work handovers, told in the channel. Read-only: the office only watches `orca orchestration
// worker-list`; nothing here can start, steer or stop a worker.
const ORCA_TAKE = {
  kodcu: ["yine ben mi? ...peki, ver bakalım 😤", "kartı aldım. kusursuz olacak. her zamanki gibi.", "/me kartı kapıp masasına homurdanarak dönüyor"],
  yerli: ["aldım! yerelde yaparım, bedava 🌿", "hemen başlıyorum! 😊", "/me kartı sevinçle göğsüne bastırıyor"],
  kaya: ["VER! ...yemekten sonra mı? hayır, şimdi. tamam.", "/me kartı baltasıyla selamlıyor"],
  cakil: ["bu kart... bir şiir gibi. alıyorum.", "/me kartı dikkatle okuyor, iç çekiyor"],
  sef: ["bunu ben alayım.", "/me kartı kendi masasına koyuyor"],
};
const ORCA_DONE = {
  kodcu: ["bitti. raporu Patron'un masasına bıraktım. hata yok. tabii ki.", "/me tableti Patron'un masasına sertçe bırakıyor"],
  yerli: ["bitirdim! sıfır bulut tokeni 🌿✨", "/me tableti Patron'a uzatıp gülümsüyor"],
  kaya: ["BİTTİ! şimdi yemek var mı?", "/me tableti masaya çakıyor"],
  cakil: ["bitti... ve güzel oldu sanırım.", "/me tableti nazikçe bırakıyor"],
  sef: ["bitti, kendim kontrol ettim ✅"],
};
const ORCA_FAIL = { kodcu: ["takıldım. bu benim suçum değil.", "/me kartı buruşturup Patron'a bakıyor"], yerli: ["ıııh takıldım 😓 yardım?"],
  kaya: ["OLMADI! ...Patron?"], cakil: ["olmadı... belki de olmaması gerekiyordu."], sef: ["bunda bir terslik var, bakıyorum"] };

// Which coworker an Orca agent id is ("codex/gpt-…" → kodcu).
export const orcaWho = (agent) => {
  const a = String(agent ?? "").toLowerCase();
  return a.startsWith("codex") ? "kodcu" : a.startsWith("opencode") ? "yerli" : a.startsWith("claude") ? "sef"
    : a.startsWith("antigravity") ? "kaya" : a.startsWith("gemini") ? "cakil" : "yerli";
};

export function orcaEvent(kind, who, label) {
  const nick = PEOPLE[who]?.nick ?? who;
  if (kind === "start") return [
    { who: "patron", text: `${nick}, sana bir iş kartı: "${label}" 📜`, delay: 0 },
    { who, text: pick(ORCA_TAKE[who] ?? ORCA_TAKE.yerli), delay: 5000 }];
  if (kind === "done") return [
    { who, text: pick(ORCA_DONE[who] ?? ORCA_DONE.yerli), delay: 0 },
    { who: "patron", text: `teşekkürler ${nick}, kontrol ediyorum ✅`, delay: 5000 }];
  return [{ who, text: pick(ORCA_FAIL[who] ?? ORCA_FAIL.yerli), delay: 0 }, { who: "patron", text: "bakıyorum, bekle 🔍", delay: 5000 }];
}
