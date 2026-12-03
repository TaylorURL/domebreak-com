// Internal helpers for the game modules. World.js doesn't re-export them.

// nations[slot] is almost always the right nation, which keeps this fast in the tick's loops.
// Searches the list when it isn't.
export const nationOf = (w, slot) => {
    const direct = w.nations[slot];
    if (direct && direct.slot === slot) return direct;
    return w.nations.find((n) => n.slot === slot);
};

// The next random number, 0 to 1. Its state is saved on the world as `_r`.
export function rand(world) {
    let a = world._r | 0;
    a = (a + 0x6d2b79f5) | 0;
    world._r = a;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// One counter for every kind of id, saved with the world, so an id is never reused.
// `p` is the prefix, like "u" for units or "e" for events.
export function nextId(world, p) {
    world._id = (world._id || 0) + 1;
    return p + world._id;
}
