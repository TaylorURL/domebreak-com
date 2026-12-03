// How a nation splits its next budget across spending areas. Doctrines scale their wants by these
// weights, so two nations with the same doctrine still buy different things.

// The spending axes, in the order the doctrines consume them.
export const AXES = ["economy", "radar", "defense", "offense", "warheads", "ground", "air", "navy", "space"];

// Weights from about 0 to 2, recomputed each think from neighbors' forces, threats, posture and
// personality.
export function assessFocus(frame, posture, personality) {
    const f = {
        economy: 1,
        radar: 0.6,
        defense: 0.8,
        offense: 0.6,
        warheads: 0.5,
        ground: 0.4,
        air: 0.4,
        navy: 0.2,
        space: 0.1,
    };

    // Economy tapers as the industrial base fills; industrialists hold it longer.
    const indFill = Math.min(
        1,
        frame.me.units.filter((u) => ["factory", "port", "refinery", "techpark"].includes(u.type)).length /
            Math.max(1, frame.me.indCap),
    );
    f.economy *= (1.4 - indFill) * (0.7 + 0.6 * personality.industrialism);

    // Paranoia raises defense and radar; incoming fire on home ground raises only defense.
    f.defense *= (0.7 + 0.6 * personality.paranoia) * (1 + Math.min(1.5, frame.pressure / 40));
    f.radar *= 0.7 + 0.6 * personality.paranoia;

    // Neighbors' forces shift the weights: enemies count fully, other non-allies at 0.4, and allies
    // not at all.
    for (const slot in frame.world.profiles) {
        if (frame.n.relations[slot] === "ally") continue;
        const p = frame.world.profiles[slot];
        const w = frame.world.enemies.some((e) => e.slot === +slot) ? 1 : 0.4;
        if (p.posture === "first-strike") {
            f.defense += 0.5 * w;
            f.radar += 0.3 * w;
        }
        if (p.posture === "steamroller") {
            f.ground += 0.5 * w;
            f.defense += 0.2 * w;
        }
        if (p.posture === "aggressive") {
            f.defense += 0.2 * w;
            f.offense += 0.2 * w;
        }
    }

    const mode = posture.mode;
    if (mode === "turtle") {
        f.defense *= 1.6;
        f.radar *= 1.3;
        f.offense *= 0.5;
        f.ground *= 0.6;
    }
    if (mode === "press") {
        f.offense *= 1.3;
        f.warheads *= 1.3;
    }
    if (mode === "blitz") {
        f.offense *= 1.5;
        f.warheads *= 1.5;
        f.ground *= 1.5;
    }
    if (mode === "decap") {
        f.offense *= 1.6;
        f.warheads *= 1.7;
    }

    // Navy is assigned rather than scaled, so a landlocked nation lands on a
    // hard zero and never buys a hull it could not float.
    if (frame.me.coastal) f.navy = (0.3 + personality.navalism) * (frame.world.atWar ? 1.2 : 0.9);
    else f.navy = 0;
    f.air *= 0.8 + 0.5 * posture.aggression;
    f.space = personality.spaceRush * Math.min(1.5, frame.me.gdp / 8);

    // Bound every axis so a stack of hot multipliers can't turn one appetite
    // into a runaway urgency that starves the rest of the doctrine.
    for (const k in f) f[k] = Math.min(2, f[k]);
    return f;
}
