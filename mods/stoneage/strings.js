// Every fixed piece of UI text in one place (characters' lines live in talk.js / pokes.js). Turkish is the
// office's language; English is kept beside it so the layout can be shared. LANG picks one.
export const LANG = "tr";

const TABLE = {
  tr: {
    unknown: "bilinmiyor",
    offline: "kapalı",
    gpu: (n) => `GPU ${n}%`,
    gpuUnknown: "GPU ?",
    models: (n) => `${n} model`,
    modelsUnknown: "? model",
    vram: (n) => `VRAM ${n}%`,
    level: { idle: "boşta", active: "çalışıyor", high: "yük altında", warning: "bellek dolu!" },
    backup: { ok: "yedekler tamam", running: "yedek alınıyor", failed: "yedek sorunu!", unknown: "yedek bilinmiyor" },
    employeeOfMonth: "AYIN ELEMANI",
    nobodyIn: "Henüz kimse yok. Bir ajan başlat, gelsin.",
    exit: "ÇIKIŞ",
    motionOff: "hareket azaltıldı",
    time: { auto: "saat", day: "gündüz", night: "gece" },
  },
  en: {
    unknown: "unknown",
    offline: "offline",
    gpu: (n) => `GPU ${n}%`,
    gpuUnknown: "GPU ?",
    models: (n) => `${n} model${n === 1 ? "" : "s"}`,
    modelsUnknown: "? models",
    vram: (n) => `VRAM ${n}%`,
    level: { idle: "idle", active: "working", high: "high load", warning: "memory full!" },
    backup: { ok: "backups OK", running: "backing up", failed: "backup problem!", unknown: "backups unknown" },
    employeeOfMonth: "EMPLOYEE OF THE MONTH",
    nobodyIn: "Nobody's in yet. Start an agent and they'll show up.",
    exit: "EXIT",
    motionOff: "reduced motion",
    time: { auto: "clock", day: "day", night: "night" },
  },
};

export const t = TABLE[LANG] ?? TABLE.tr;
