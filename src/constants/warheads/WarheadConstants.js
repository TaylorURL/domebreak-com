import {UNITS} from "../units/UnitConstants.js";

// Map warhead type -> public/icons SVG basename (production queue + arsenal UI).
export const WARHEAD_ICON = {
    standard: "wh-standard",
    cluster: "wh-cluster",
    hgv: "wh-hgv",
    thermo: "wh-thermo",
    sicbm: "wh-standard",
    thermomirv: "wh-thermo",
};

// Each strike uses one warhead of the loaded type. SkyLayer paints incoming rounds red, so warheads
// differ in flight by plume shape and weight, never by color.
export const WARHEADS = {
    standard: {
        name: "Conventional",
        short: "CONV",
        role: "Balanced", // one-word niche, surfaced on the payload picker chip
        dmgMult: 1.0,
        prodCost: 30,
        prodTime: 4,
        blastKm: 70, // ground-zero blast radius; units inside take proximity-scaled damage
        flame: "#ffffff", // exhaust/glow ink (SkyLayer --flame); trail is the smoke-plume ink
        trail: "#9a9a9a",
        trailW: 2.4,
        desc: "Conventional single warhead. Cheap and quick to build.",
    },
    cluster: {
        name: "Cluster",
        short: "CLU",
        role: "Area",
        mirv: true, // splits into submunitions at reentry
        dmgMult: 0.75,
        prodCost: 55,
        prodTime: 6,
        splash: 240,
        subCount: 8,
        spread: 300,
        subDmgFrac: 0.25, // each sub-warhead carries this fraction of the bus damage
        primaryShare: 0.5, // share of subs that stay on the primary target; the rest fan out
        blastKm: 0, // area comes from the MIRV pattern (splash), not a single blast
        flame: "#f4f4f4",
        trail: "#8e8e8e",
        trailW: 2.2,
        desc: "MIRV bus that splits into 8 warheads on reentry; half strike the target, half fan out to nearby targets.",
    },
    hgv: {
        name: "Hypersonic Missile",
        short: "HYP",
        role: "Fast",
        dmgMult: 1.6,
        prodCost: 90,
        prodTime: 8,
        blastKm: 90, // kinetic terminal impact — a tight, hard-hitting blast
        evasion: 0.32, // maneuvering glide body; added to the projectile's intercept-evasion
        speedMult: 2.0, // boost-glide overspeed — multiplies the firing platform's projectile speed (2x other missiles)
        flame: "#ffffff",
        trail: "#c8c8c8", // thin ionization streak — a glide body, not a rocket plume
        trailW: 1.7,
        desc: "Maneuvering kinetic glide body, the fastest round in the arsenal and very hard to intercept. The Hypersonic Battery's signature round.",
    },
    thermo: {
        name: "Thermonuclear",
        short: "THR",
        role: "Heavy",
        dmgMult: 2.4,
        prodCost: 130,
        prodTime: 11,
        blastKm: 170, // vast fireball — a wide blast on top of the lingering fallout cloud
        flame: "#ffffff",
        trail: "#b4b4b4", // heavy, dense plume off a big booster
        trailW: 3.0,
        desc: "City-killer yield. Expensive and slow to produce.",
    },
    // Single heavy ballistic round of the road-mobile TEL — bigger warhead than a
    // conventional ICBM, shorter reach than a silo. Single-round, so no warhead picker.
    sicbm: {
        name: "SICBM",
        short: "SICBM",
        role: "Mobile",
        dmgMult: 1.4,
        prodCost: 55,
        prodTime: 6,
        blastKm: 100,
        flame: "#f4f4f4",
        trail: "#9a9a9a",
        trailW: 2.6,
        desc: "Road-mobile short-range ballistic missile with a heavy single warhead. Fired by the TEL.",
    },
    // Splits into fewer warheads than Cluster, each leaving fallout, so it hits several cities at once.
    thermomirv: {
        name: "Thermonuclear MIRV",
        short: "TMRV",
        role: "Heavy MIRV",
        mirv: true,
        dmgMult: 2.4,
        prodCost: 210,
        prodTime: 17,
        splash: 280,
        subCount: 3,
        spread: 320,
        subDmgFrac: 0.6, // each thermo sub carries this fraction of the bus damage
        primaryShare: 0.34, // ~1 of 3 subs stays on the primary; the rest fan to other cities
        blastKm: 120,
        flame: "#ffffff",
        trail: "#b4b4b4",
        trailW: 3.0,
        desc: "Multi-warhead thermonuclear bus that splits into three city-killers on reentry, each leaving fallout.",
    },
};
// Blast damage hits other units within blastKm, falling off toward the edge. The target already takes the
// full hit, and cities take no blast, so scoring still comes from aimed strikes.
export const BLAST = {
    aoeShare: 0.6, // peak blast damage as a fraction of the warhead's full yield, at ground zero
    edgeFrac: 0.3, // fraction of that peak still dealt at the blast edge (0..1); core is 1
};
// Fraction of flight at which a MIRV bus (cluster / thermo-MIRV) releases its
// warheads — split early so the submunitions fan out over a long terminal run.
export const MIRV_SPLIT_AT = 0.3;
// Warhead display/cycling order (arsenal UI, loadout toggles).
export const WARHEAD_ORDER = ["standard", "cluster", "thermo", "thermomirv", "hgv", "sicbm"];
// Warhead stockpile every nation starts the match with.
export const AMMO_START = {standard: 6, cluster: 0, thermo: 0, thermomirv: 0, hgv: 0, sicbm: 0};

// The warheads a launcher may load: its `ammo` list, or the full order. The strike UI, fire logic and
// setWarhead all check this, so no launcher shows or loads a payload it can't carry.
export function allowedAmmo(type) {
    return UNITS[type]?.ammo || WARHEAD_ORDER;
}
// A new launcher loads Standard, or its signature round when its `ammo` list leaves Standard out
// (the TEL, the hypersonic battery, the orbital platform).
export function initialWarhead(type) {
    const u = UNITS[type];
    if (!u?.warheads) return "standard";
    const allowed = allowedAmmo(type);
    if (allowed.includes("standard")) return "standard";
    return u.signature && allowed.includes(u.signature) ? u.signature : allowed[0];
}
// The launcher types that can fire a warhead, in unit order, for each munition card's "fires from" icons.
export function launchersForAmmo(key) {
    return Object.keys(UNITS).filter((t) => UNITS[t].warheads && allowedAmmo(t).includes(key));
}

// Fallout clouds drift with the wind and damage every city and unit inside, friend or foe, until they decay.
export const FALLOUT = {
    warheads: ["thermo", "thermomirv"], // warhead keys that leave a fallout cloud on impact
    radiusKm: 240, // contamination radius at ground zero
    lifeSec: 80, // sim seconds the cloud lingers before full decay
    riseSec: 6, // seconds to reach peak intensity after detonation
    fadeFrac: 0.55, // fraction of life spent at peak before decay begins
    dmgPerSec: 2.2, // hp/sec at the cloud core, at peak intensity
    edgeFalloff: 0.35, // intensity retained at the cloud edge (0..1); core is 1
    driftKmPerSec: 1.1, // prevailing-wind drift speed of the cloud center
    driftHeadingDeg: 90, // drift bearing (90 = due east / westerlies)
};
