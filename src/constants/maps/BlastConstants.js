// How big each kind of explosion is drawn (CSS px across its canvas) and how long it plays (ms).
// The website removes one at 820 ms, so the flash, the ring and the fire all peak well before that.
export const BLASTS = {
    hit: {size: 132, life: 2200},
    destroy: {size: 208, life: 3200},
    intercept: {size: 104, life: 1200},
    mirv: {size: 64, life: 760},
    miss: {size: 48, life: 800},
};

// The red reticle over a destroyed unit.
export const KILL_MARK_MS = 1400;

// Seconds of game time an impact leaves its ring on the map.
export const IMPACT_MARK_SEC = 45;
