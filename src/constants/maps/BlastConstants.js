// How big each kind of explosion is drawn (CSS px across its canvas) and how long it plays (ms).
// The website removes one at 820 ms, so the flash, the shock front and the fire all peak well before that.
export const BLASTS = {
    hit: {size: 144, life: 2600},
    destroy: {size: 188, life: 3200},
    intercept: {size: 92, life: 1500},
    mirv: {size: 64, life: 760},
    miss: {size: 48, life: 800},
};

// The burst each warhead makes when it lands: its shape, the size of its canvas and how long it plays.
// "shell" is ground fire, or a death no missile caused at that spot.
export const WARHEAD_BLASTS = {
    standard: {shape: "blast", size: 144, life: 2600},
    sicbm: {shape: "blast", size: 176, life: 2900},
    cluster: {shape: "cluster", size: 104, life: 1700},
    hgv: {shape: "lance", size: 208, life: 2300},
    thermo: {shape: "mushroom", size: 340, life: 4600},
    thermomirv: {shape: "mushroom", size: 210, life: 3800},
    shell: {shape: "shell", size: 72, life: 1300},
};

// The canvas size, life and shape of one explosion.
export function blastSpec(kind, warhead) {
    const landed = kind === "hit" || kind === "destroy";
    if (landed && WARHEAD_BLASTS[warhead]) return WARHEAD_BLASTS[warhead];
    return {shape: landed ? "blast" : "air", ...(BLASTS[kind] || BLASTS.hit)};
}

// The red reticle over a destroyed unit.
export const KILL_MARK_MS = 1400;

// Seconds of game time an impact leaves its ring on the map.
export const IMPACT_MARK_SEC = 45;
