// Scene time → part of the day and its routines (pure: no gpui, testable with node: art-src/test-daypart.mjs).
//
// The scene time is the time button's choice (morning 07:00, day 12:00, sunset 18:15, night 22:00) or, on "clock",
// the real time. It drives the light (daylight.js) and these routines; things tied to real data stay on real time
// (the wall clock, TAMGA's backup check).
export const PARTS = ["morning", "day", "sunset", "night"];

// minute of the day (0..1439) → part
export function partOf(minute) {
  const m = ((minute % 1440) + 1440) % 1440;
  if (m >= 330 && m < 600) return "morning";   // 05:30–10:00
  if (m >= 600 && m < 1020) return "day";      // 10:00–17:00
  if (m >= 1020 && m < 1200) return "sunset";  // 17:00–20:00
  return "night";                              // 20:00–05:30
}

// How long someone idle stands about before taking a couch seat (ms): sooner in the evening, very soon at night.
export const NAP_AFTER = { morning: 10 * 60000, day: 10 * 60000, sunset: 4 * 60000, night: 60000 };

// What people say at the water jar, by part of the day.
export const CHAT = {
  morning: ["günaydın!", "🥱", "kahve? yani su ☕", "erken kalkan yol alır", "🌅", "uyanamadım", "su!", "hmm", "🦴", "lgtm"],
  day: ["…", "🍖", "lgtm", "ateş?", "🦴", "ship it", "harika", "brb", "taş > kağıt", "🎉", "su?", "hmm", "🦕", "yont!"],
  sunset: ["akşam oldu 🌇", "acıktım", "mangal?", "son commit!", "🍖", "yoruldum", "yarın devam", "hmm", "🦴", "brb"],
  night: ["🥱", "uykum geldi", "zzz…", "son bir test", "🌙", "geç oldu", "hmm", "yarın…", "🦉", "lgtm"],
};

// The routines that run once when the scene enters a part of the day (and the switch that turns them off for the
// first look after loading: the office does not replay a morning just because it was opened in the morning).
export const ON_ENTER = {
  morning: ["birdDawnCall", "dinoWakes", "morningSweep"],
  day: [],
  sunset: ["eveningSnack"],
  night: ["dinoToNest"],
};

// The routines to run now, given the previous and the current part. `first` (no previous part yet) runs nothing.
// A new day in the scene: entering the morning, or jumping straight from the evening or the night to the day
// (the time button). Whoever left "for the rest of the day" (the bird that fled, the toddler taken home) comes back.
export const isNewDay = (prev, now) => Boolean(prev) && prev !== now && (now === "morning" || (now === "day" && (prev === "sunset" || prev === "night")));

export function entering(prev, now) {
  if (!prev || prev === now) return [];
  return [...(isNewDay(prev, now) ? ["newDay"] : []), ...(ON_ENTER[now] ?? [])];
}
