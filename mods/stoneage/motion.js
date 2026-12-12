// Animation policy, in one place (no gpui-kit prototypes are touched).
//
// Reduced motion (the 🐢 button, shared "stoneage.reducedMotion"): while the office builds its elements,
// MOTION.reduced says whether decorative motion is off. Every decorative animation goes through here:
//   - loop(el, prop, policy)   a pulse / sway (.loop): skipped, the element rests at its base look
//   - frames(el, list, ms)     cycling text (.frames, e.g. "z zz zzz"): the first entry, still
//   - animated WebP sprites    art.js draws the first frame (assets/still/<name>.png) instead
//   - decorative timers        main.js schedules none (outdoor life, the bird's lap of the room)
// Walking (transitions: a change of place) is not decoration and keeps working.
export const MOTION = { reduced: false };
export const loop = (el, property, policy) => (MOTION.reduced ? el : el.loop(property, policy));
export const frames = (el, list, ms) => (MOTION.reduced ? el.child(list[0] ?? "") : el.frames(list, ms));
