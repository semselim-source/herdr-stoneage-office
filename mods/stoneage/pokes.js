// Click a living thing in the office and it does one of five little scenes (picked at random, never the same twice
// in a row). Cosmetic only: a line in #ofis + a speech bubble, a body move (bounce, shake, spin-hop…) and a small
// effect (hearts, notes, sparkles, sweat, dust, zZ, a roar). Nothing here touches a terminal, an agent or a file.
//
// fx: hearts | notes | sparkles | sweat | dust | zz | roar | stars | tears | steam
// move: bounce | shake | hop | wobble | none
// anim: an optional animation for people while it plays (cheer, help, drink, eat)

export const POKES = {
  patron: [
    { text: "/me taş tableti okuyup gözlüğünü düzeltiyor 👓", fx: "none", move: "none", anim: "read" },
    { text: "sen, şu işi al. sen de şunu. harika! 👉", fx: "stars", move: "none", anim: "order" },
    { text: "büyük patron! buyurun, rapor hazır", fx: "sweat", move: "hop" },
    { text: "kafam mı? cilalı obsidyen. bakım istemez ✨", fx: "sparkles", move: "bounce", anim: "cheer" },
    { text: "kravat mı? ateşten sonraki en büyük icat 👔", fx: "notes", move: "wobble" },
  ],
  sef: [
    { text: "neden taşlar hiç kaybolmaz? çünkü hep yerinde dururlar 😄", fx: "stars", move: "bounce", anim: "cheer" },
    { text: "takım, harika gidiyoruz! 👏", fx: "sparkles", move: "hop", anim: "cheer" },
    { text: "kahve mi? ah doğru, henüz icat edilmedi ☕", fx: "steam", move: "none", anim: "drink" },
    { text: "kim dürttü beni? ...ah, büyük patron! 🙂", fx: "sweat", move: "shake" },
    { text: "/me sakalını sıvazlayıp düşünüyor 🧔", fx: "notes", move: "wobble" },
  ],
  kodcu: [
    { text: "DOKUNMA! derliyorum 😤", fx: "steam", move: "shake", anim: "help" },
    { text: "...bu kod benim değil. yemin ederim.", fx: "sweat", move: "wobble" },
    { text: "tamam, bir şaka: noktalı virgül girmiş bara... boşver.", fx: "notes", move: "bounce" },
    { text: "/me sinirden ıslık çalıyor 🎵", fx: "notes", move: "hop" },
    { text: "Şef'e söylemeyin ama... bugün iyiyim 😏", fx: "hearts", move: "none" },
  ],
  yerli: [
    { text: "hihi gıdıklanıyorum! 🌿", fx: "hearts", move: "bounce", anim: "cheer" },
    { text: "yerelim ve mutluyum! 😊", fx: "sparkles", move: "hop" },
    { text: "/me sana bir çiçek uzatıyor 🌸", fx: "hearts", move: "none" },
    { text: "la la la, bulut yok fatura yok 🎵", fx: "notes", move: "wobble" },
    { text: "sıfır token! 🎉", fx: "stars", move: "hop", anim: "cheer" },
  ],
  kaya: [
    { text: "ACIKTIM! 🍖", fx: "steam", move: "bounce", anim: "eat" },
    { text: "NE?! ...pardon, uyukluyordum", fx: "zz", move: "shake" },
    { text: "/me göğsünü davul gibi çalıyor 🥁", fx: "notes", move: "hop" },
    { text: "sana da et var mı? bende yok. ama sorayım dedim 🍖", fx: "hearts", move: "wobble" },
    { text: "BALTAM NEREDE?! ...ah, kemerimde.", fx: "sweat", move: "shake", anim: "help" },
  ],
  cakil: [
    { text: "/me rüzgâra bir şiir fısıldıyor 🍃", fx: "sparkles", move: "wobble" },
    { text: "teşekkürler... iyi geldi 🥹", fx: "hearts", move: "none" },
    { text: "bugün hüzünlü bir gün... ama sen iyisin", fx: "tears", move: "none" },
    { text: "/me eski bir mağara türküsü mırıldanıyor 🎵", fx: "notes", move: "wobble" },
    { text: "ah! korkuttun beni 😳", fx: "sweat", move: "hop" },
  ],
  courier: [
    { text: "acelem var, acelem var! 🏃", fx: "dust", move: "shake" },
    { text: "imza? taşa kazı lütfen ✍️", fx: "sparkles", move: "bounce" },
    { text: "/me sepetini düzeltiyor", fx: "dust", move: "wobble" },
    { text: "bugün 40 mağara gezdim 😮‍💨", fx: "sweat", move: "none" },
    { text: "kargo kırılmadı! ...sanırım 📦", fx: "stars", move: "hop" },
  ],
  cat: [
    { text: "RAWR! 🦖", fx: "roar", move: "shake" },
    { text: "/me kuyruğunu sallayarak zıplıyor", fx: "hearts", move: "hop" },
    { text: "/me minik bir kükreme deniyor: rawr?", fx: "roar", move: "bounce" },
    { text: "/me esneyip kıvrılıyor", fx: "zz", move: "none" },
    { text: "/me parmağını yalıyor 👅", fx: "hearts", move: "wobble" },
  ],
  mammoth: [
    { text: "pfrrrt! 🎺", fx: "notes", move: "shake" },
    { text: "hapşu! 💦", fx: "tears", move: "hop" },
    { text: "/me hortumunu sevgiyle sallıyor", fx: "hearts", move: "wobble" },
    { text: "/me tombul tombul zıplıyor", fx: "dust", move: "bounce" },
    { text: "/me kulaklarını pır pır ettiriyor", fx: "sparkles", move: "shake" },
  ],
  baby: [
    { text: "agu! 😄", fx: "hearts", move: "bounce" },
    { text: "/me çıngırağını sallıyor 🎵", fx: "notes", move: "shake" },
    { text: "baba? mama? 🥺", fx: "sparkles", move: "none" },
    { text: "cee! 🙈", fx: "stars", move: "hop" },
    { text: "/me kıkır kıkır gülüyor", fx: "hearts", move: "wobble" },
  ],
  tortoise: [
    { text: "zZ... ha?! iş mi var? 🧹", fx: "dust", move: "shake", sweep: true },
    { text: "/me ateş böceği lambasını yakıyor ✨", fx: "sparkles", move: "none" },
    { text: "/me yavaşça bir tur süpürüyor", fx: "dust", move: "wobble", sweep: true },
    { text: "acele etme... ben hiç etmem 🐢", fx: "zz", move: "none" },
    { text: "/me kabuğunu parlatıyor", fx: "stars", move: "bounce" },
  ],
  bird: [
    { text: "SKREEE! 🦅", fx: "roar", move: "shake" },
    { text: "/me havada taklacı bir dalış yapıyor", fx: "sparkles", move: "hop" },
    { text: "/me kanatlarını çırpıp selam veriyor", fx: "hearts", move: "wobble" },
    { text: "kaaa! kaaa!", fx: "notes", move: "bounce" },
    { text: "/me süzülerek bir tur atıyor", fx: "dust", move: "wobble" },
  ],
  grill: [
    { text: "cızzz! 🔥", fx: "sparkles", move: "shake", bite: true },
    { text: "/me mangaldan nefis bir koku yükseliyor 🍖", fx: "steam", move: "none", bite: true },
    { text: "/me közler çıtırdıyor", fx: "stars", move: "wobble" },
    { text: "/me yağ damlası ateşe düşüp alevleniyor", fx: "sparkles", move: "bounce", bite: true },
    { text: "/me duman halkalar çiziyor", fx: "steam", move: "none" },
  ],
};

// One of the five, never the same as last time for that target.
export function pickPoke(who, last) {
  const list = POKES[who] ?? POKES.yerli;
  let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && i === last) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
  return { i, ...list[i] };
}
