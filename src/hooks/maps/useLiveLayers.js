// Builds the GeoJSON for GameView's map layers. The world changes in place, so each memo reruns on
// w.time, which exhaustive-deps can't follow.
/* eslint-disable react-hooks/exhaustive-deps */
import {useMemo, useRef} from "react";
import {
    airborne,
    alliedSlots,
    defenseMinRange,
    defenseRange,
    falloutIntensity,
    isActive,
    neutralSlotSet,
    radarRangeOf,
    sharedSensorsOf,
    sharedSubSensorsOf,
    UNITS,
    unitVisibleTo,
    vitalityOf,
} from "../../models/worlds/World.js";
import {CAPTURE, NEUTRAL} from "../../constants/games/GameConstants.js";
import {circle, gcTrail, geoCircle, GEODESIC_MAX_KM, withinKm} from "../../utils/geo/GeodesicUtility.js";

// Rings are true circles on the globe and Mercator discs on the flat map. Past GEODESIC_MAX_KM a globe
// circle folds over the far side, so near-global ranges stay Mercator discs.
const coverageRing = (globe, lng, lat, km, steps, innerKm = 0) =>
    (globe && km <= GEODESIC_MAX_KM ? geoCircle : circle)(lng, lat, km, steps, innerKm);

// Sensor rings are pale blue (--cyan) and strike rings white. These are literal colors because
// MapLibre paint runs in its own worker, which can't read CSS variables.
const SENSOR_INK = "#9ecbff";
const STRIKE_INK = "#ffffff";

// Checksums of what each layer draws, so on a tick where nothing moved a memo returns its old object
// and the map skips its deep compare.
const foldNum = (sig, n) => (Math.imul(sig, 31) + n) | 0;
const foldStr = (sig, s) => {
    for (let i = 0; i < s.length; i++) sig = (Math.imul(sig, 31) + s.charCodeAt(i)) | 0;
    return sig;
};

// Shared empty FeatureCollection: a stable identity for "nothing to draw", so
// idle overlays hand the map the same object every tick. Never mutated.
const EMPTY_FC = {type: "FeatureCollection", features: []};
const EMPTY_RADAR = {radarFC: EMPTY_FC, radarEmitters: []};

// A city of this many people is drawn at full size.
const CITY_FULL_SIZE_POP = 12e6;
const NAMED_PER_NATION = 5;

// The five largest cities of the player and of each nation they are at war with, which are named from far out.
function largestCities(w, mySlot, me) {
    const bySlot = new Map([[mySlot, []]]);
    for (const n of w.nations) if (n.active !== false && me?.relations?.[n.slot] === "war") bySlot.set(n.slot, []);
    for (const c of w.cities) if (c.alive) bySlot.get(c.slot)?.push(c);
    const ids = new Set();
    for (const list of bySlot.values()) {
        list.sort((a, b) => b.pop - a.pop);
        for (const c of list.slice(0, NAMED_PER_NATION)) ids.add(c.id);
    }
    return ids;
}

export function useLiveLayers({w, mySlot, backdrop, layers, selUnit, teamColor, globe, battlePreview}) {
    const backdropFC = useMemo(
        () => ({
            type: "FeatureCollection",
            features: (backdrop || []).map((c) => ({
                type: "Feature",
                properties: {cap: c.cap ? 1 : 0},
                geometry: {type: "Point", coordinates: [c.lng, c.lat]},
            })),
        }),
        [backdrop],
    );
    // Neutral cities within annexBorderKm of the player's cities: the ones troops can take (annexCity in
    // Occupation.js). Keyed on ownership only, since city positions never change.
    const borderNeutralSigRef = useRef(null);
    const borderNeutralRef = useRef(null);
    const borderNeutralIds = useMemo(() => {
        let sig = foldNum(0, mySlot);
        for (const c of w.cities) sig = foldNum(sig, c.slot * 2 + (c.alive ? 1 : 0));
        if (borderNeutralRef.current && sig === borderNeutralSigRef.current) return borderNeutralRef.current;
        borderNeutralSigRef.current = sig;
        const mine = w.cities.filter((c) => c.alive && c.slot === mySlot);
        const ids = new Set();
        const neutral = mine.length ? neutralSlotSet(w) : null;
        if (neutral?.size)
            for (const c of w.cities) {
                if (!c.alive || !neutral.has(c.slot)) continue;
                if (mine.some((o) => withinKm(o.lng, o.lat, c.lng, c.lat, NEUTRAL.annexBorderKm))) ids.add(c.id);
            }
        borderNeutralRef.current = ids;
        return ids;
    }, [w.cities, w.time, mySlot]);

    // Of the neutral cities, only the bordering ones above get a dot. Rebuilding all 2565 cities is the map's
    // biggest per-tick cost, so it waits on a checksum of everything a dot shows.
    const liveSigRef = useRef(null);
    const liveFCRef = useRef(null);
    const liveFC = useMemo(() => {
        const me = w.nations.find((n) => n.slot === mySlot);
        let sig = foldNum(0, mySlot);
        for (const n of w.nations) {
            const rel =
                n.slot === mySlot ? 3 : me?.relations[n.slot] === "war" ? 2 : me?.relations[n.slot] === "ally" ? 1 : 0;
            sig = foldNum(sig, n.slot * 8 + (n.active !== false ? 4 : 0) + rel);
        }
        for (const c of w.cities) {
            sig = foldNum(sig, c.slot * 4 + (c.alive ? 2 : 0));
            sig = foldNum(sig, Math.round(vitalityOf(c) * 255));
        }
        if (liveFCRef.current && sig === liveSigRef.current) return liveFCRef.current;
        liveSigRef.current = sig;
        const named = largestCities(w, mySlot, me);
        liveFCRef.current = {
            type: "FeatureCollection",
            features: w.cities.reduce((acc, c) => {
                // Active nations' cities always draw; a neutral city draws only while it borders the player.
                const active = isActive(w, c.slot);
                if (!active && !borderNeutralIds.has(c.id)) return acc;
                acc.push({
                    type: "Feature",
                    properties: {
                        id: c.id,
                        cap: c.cap ? 1 : 0,
                        mine: c.slot === mySlot ? 1 : 0,
                        neutral: active ? 0 : 1, // a bordering neutral the player can annex
                        dead: c.alive ? 0 : 1,
                        vit: c.alive ? vitalityOf(c) : 1,
                        color: c.alive ? teamColor(c.slot) : "#4b5c70",
                        name: c.name || "",
                        // 0 to 1 by population, on a square root so area follows the number of people.
                        size: Math.min(1, Math.sqrt((c.pop || 0) / CITY_FULL_SIZE_POP)),
                        tier: c.cap || named.has(c.id) ? 0 : c.pop >= 3e6 ? 1 : c.pop >= 8e5 ? 2 : 3,
                    },
                    geometry: {type: "Point", coordinates: [c.lng, c.lat]},
                });
                return acc;
            }, []),
        };
        return liveFCRef.current;
    }, [w.cities, w.nations, w.time, mySlot, borderNeutralIds]);

    // One polygon per fallout cloud, faded by the same curve that sets its damage. Everyone sees it,
    // through fog of war too.
    const falloutFC = useMemo(() => {
        const clouds = (w.effects || []).filter((fx) => fx.type === "fallout");
        if (!clouds.length) return EMPTY_FC; // stable identity — no clouds costs nothing per tick
        return {
            type: "FeatureCollection",
            features: clouds.map((fx) => {
                const c = coverageRing(globe, fx.lng, fx.lat, fx.radiusKm, 48);
                c.properties = {intensity: falloutIntensity(fx.age)};
                return c;
            }),
        };
    }, [w.effects, w.time, globe]);

    // A ring around each city being captured, in the captor's color and filled by progress.
    // Like fallout, it shows through fog of war.
    const captureFC = useMemo(() => {
        const taking = w.cities.filter((c) => c.alive && c.capture && c.capture.progress > 0.02);
        if (!taking.length) return EMPTY_FC; // stable identity — peacetime costs one cheap scan
        return {
            type: "FeatureCollection",
            features: taking.map((c) => {
                const f = coverageRing(globe, c.lng, c.lat, CAPTURE.holdKm, 40);
                f.properties = {color: teamColor(c.capture.slot), progress: c.capture.progress};
                return f;
            }),
        };
    }, [w.cities, w.time, teamColor, globe]);

    // Fog of war: enemy units show only inside the sensor cover the player shares with allies. Everything
    // below draws from visUnits so nothing hidden leaks onto the map.
    const mySensors = useMemo(() => sharedSensorsOf(w, mySlot), [w.units, w.time, mySlot]);
    const mySubSensors = useMemo(() => sharedSubSensorsOf(w, mySlot), [w.units, w.time, mySlot]);
    // The player and every living ally, whose radar rings all show on the player's map.
    const radarSlots = useMemo(() => new Set([mySlot, ...alliedSlots(w, mySlot)]), [w.nations, w.time, mySlot]);
    // Precomputed sensor lists are threaded into unitVisibleTo so the fog filter
    // is O(units) instead of O(units^2) (it would otherwise rebuild sensorsOf per unit).
    const visUnits = useMemo(
        () => w.units.filter((u) => unitVisibleTo(w, mySlot, u, mySensors, mySubSensors)),
        [w.units, w.time, mySlot, mySensors, mySubSensors],
    );
    // Where the player last saw each foreign unit. A hidden unit's live position never leaves this hook.
    const seenAtRef = useRef(new Map());
    const visIds = useMemo(() => {
        const seenAt = seenAtRef.current;
        if (seenAt.size > w.units.length) {
            const living = new Set(w.units.map((u) => u.id));
            for (const id of seenAt.keys()) if (!living.has(id)) seenAt.delete(id);
        }
        const ids = new Set();
        for (const u of visUnits) {
            ids.add(u.id);
            if (u.slot !== mySlot) seenAt.set(u.id, {lng: u.lng, lat: u.lat});
        }
        return ids;
    }, [visUnits, mySlot]);
    const sees = (t) => !t.type || visIds.has(t.id);
    const lastSeen = (id) => seenAtRef.current.get(id) || null;
    // Where to draw an order against a target: on it while it is seen, else where it was last known, which
    // after a load is the spot the player's missiles are flying at. Null when neither is known.
    const knownPoint = (t) => {
        if (sees(t)) return t;
        const p = lastSeen(t.id) || w.projectiles.find((x) => x.slot === mySlot && x.targetId === t.id);
        return p ? {lng: p.toLng ?? p.lng, lat: p.toLat ?? p.lat} : null;
    };

    // Radar rings for the player's and allies' sensors, never an enemy's. They rebuild only when a checksum
    // of emitter position and range, or the projection, changes.
    const radarSigRef = useRef(null);
    const radarRef = useRef(null);
    const {radarFC, radarEmitters} = useMemo(() => {
        if (!layers.radar) return EMPTY_RADAR;
        const emitters = visUnits.filter(
            (u) => radarSlots.has(u.slot) && u.hp > 0 && radarRangeOf(u.type) > 0 && airborne(u),
        );
        let sig = foldNum(0, globe ? 1 : 2);
        for (const u of emitters) {
            sig = foldStr(sig, u.id);
            sig = foldNum(sig, Math.round(u.lng * 1e5));
            sig = foldNum(sig, Math.round(u.lat * 1e5));
            sig = foldNum(sig, Math.round(radarRangeOf(u.type)));
        }
        if (radarRef.current && sig === radarSigRef.current) return radarRef.current;
        radarSigRef.current = sig;
        radarRef.current = {
            radarFC: {
                type: "FeatureCollection",
                features: emitters.map((u) => {
                    const c = coverageRing(globe, u.lng, u.lat, radarRangeOf(u.type), 44);
                    c.properties = {color: SENSOR_INK};
                    return c;
                }),
            },
            radarEmitters: emitters.map((u) => ({
                lng: u.lng,
                lat: u.lat,
                rKm: radarRangeOf(u.type),
                color: SENSOR_INK,
            })),
        };
        return radarRef.current;
    }, [layers.radar, w.units, w.time, mySlot, radarSlots, globe]);
    // Same check for defense bubbles, using the live range because a radar link stretches it.
    const defenseSigRef = useRef(null);
    const defenseFCRef = useRef(null);
    const defenseFC = useMemo(() => {
        if (!layers.defense) return EMPTY_FC;
        const batteries = visUnits.filter((u) => UNITS[u.type].kind === "defense" && u.hp > 0);
        let sig = foldNum(0, globe ? 1 : 2);
        for (const u of batteries) {
            sig = foldStr(sig, u.id);
            sig = foldNum(sig, Math.round(u.lng * 1e5));
            sig = foldNum(sig, Math.round(u.lat * 1e5));
            sig = foldNum(sig, Math.round(defenseRange(w, u)));
            sig = foldStr(sig, teamColor(u.slot));
        }
        if (defenseFCRef.current && sig === defenseSigRef.current) return defenseFCRef.current;
        defenseSigRef.current = sig;
        defenseFCRef.current = {
            type: "FeatureCollection",
            features: batteries.map((u) => {
                const c = coverageRing(globe, u.lng, u.lat, defenseRange(w, u), 40, defenseMinRange(w, u));
                c.properties = {color: teamColor(u.slot)};
                return c;
            }),
        };
        return defenseFCRef.current;
    }, [layers.defense, w.units, w.time, globe]);
    const popFC = useMemo(
        () =>
            layers.pop
                ? {
                      type: "FeatureCollection",
                      features: [...w.cities.filter((c) => c.alive), ...(backdrop || [])].map((c) => ({
                          type: "Feature",
                          properties: {wt: Math.min(1, (c.pop || c.p || 0) / 6e6)},
                          geometry: {type: "Point", coordinates: [c.lng, c.lat]},
                      })),
                  }
                : {type: "FeatureCollection", features: []},
        [layers.pop, backdrop, w.cities],
    );

    const ranges = useMemo(() => {
        const f = [];
        const sel = w.units.find((u) => u.id === selUnit && u.slot === mySlot);
        if (sel) {
            const def = UNITS[sel.type];
            let radius = null,
                isRadar = 0,
                isStrike = 0;
            if (def.kind === "defense") radius = defenseRange(w, sel);
            else if (def.kind === "support") {
                // Sensors show their true coverage — same circle the radar layer
                // draws, so selection and coverage never disagree.
                radius = def.detect ? radarRangeOf(sel.type) : def.range;
                isRadar = 1;
            } else if (def.kind === "offense") {
                // Strike units show how far their weapon reaches, even when that is nearly the whole globe.
                radius = def.range;
                isStrike = 1;
            }
            // An airstrip (or other sortie platform) shows how far its bomber sorties
            // reach — the white strike ring — rather than its short runway footprint.
            if (def.sortieKm) {
                radius = def.sortieKm;
                isStrike = 1;
                isRadar = 0;
            }
            // Sensor, orbital and strike rings always draw. Other rings over 4000 km are skipped as clutter.
            if (radius && (def.detect || def.orbital || isStrike || radius <= 4000)) {
                const c = coverageRing(
                    globe,
                    sel.lng,
                    sel.lat,
                    radius,
                    56,
                    def.kind === "defense" ? defenseMinRange(w, sel) : 0,
                );
                c.properties = {
                    color: isRadar ? SENSOR_INK : isStrike ? STRIKE_INK : teamColor(mySlot),
                    sel: 1,
                    radar: isRadar,
                };
                f.push(c);
            }
        }
        // PlacementGhost draws the ring of a unit being placed, so moving the cursor doesn't re-render GameView.
        return {type: "FeatureCollection", features: f};
    }, [w.units, w.time, selUnit, mySlot, globe]);

    const cmdLines = useMemo(
        () => ({
            type: "FeatureCollection",
            features: w.units
                .filter((u) => u.slot === mySlot && u.targetId)
                .map((u) => {
                    const target =
                        w.cities.find((c) => c.id === u.targetId) || w.units.find((x) => x.id === u.targetId);
                    const t = target && knownPoint(target);
                    return t
                        ? {
                              type: "Feature",
                              properties: {},
                              geometry: {type: "LineString", coordinates: gcTrail(u.lng, u.lat, t.lng, t.lat, 1, 18)},
                          }
                        : null;
                })
                .filter(Boolean),
        }),
        [w.units, w.time, mySlot, visIds],
    );
    // Course lines for the player's moving ships. Longitudes unwrap leg by leg so a dateline
    // crossing doesn't streak across the map.
    const sailLines = useMemo(
        () => ({
            type: "FeatureCollection",
            features: w.units
                .filter((u) => u.slot === mySlot && u.dest)
                .flatMap((u) => {
                    const coords = [[u.lng, u.lat]];
                    for (const wp of u.route?.length ? u.route : [u.dest]) {
                        const prev = coords[coords.length - 1][0];
                        coords.push([wp.lng + Math.round((prev - wp.lng) / 360) * 360, wp.lat]);
                    }
                    return [
                        {
                            type: "Feature",
                            properties: {k: "line"},
                            geometry: {type: "LineString", coordinates: coords},
                        },
                        {
                            type: "Feature",
                            properties: {k: "dot"},
                            geometry: {type: "Point", coordinates: coords[coords.length - 1]},
                        },
                    ];
                }),
        }),
        [w.units, w.time, mySlot],
    );

    // Battle plan preview, from the same solve the reconciler fires (planPreview in BattlePlan.js), so the
    // lines match the real orders. Empty while the Battle Planning panel is closed.
    const preview = useMemo(() => {
        if (!battlePreview) return null;
        // A target out of sight is drawn where it was last known, or not at all.
        const units = new Map(w.units.map((u) => [u.id, u]));
        const moved = new Map();
        const targets = [];
        for (const t of battlePreview.targets) {
            const unit = units.get(t.id);
            const at = unit ? knownPoint(unit) : t;
            if (at) targets.push({...t, lng: at.lng, lat: at.lat});
            moved.set(`${t.lng},${t.lat}`, at);
        }
        const arcs = [];
        for (const a of battlePreview.arcs) {
            const at = moved.get(`${a.to[0]},${a.to[1]}`);
            if (at) arcs.push({from: a.from, to: [at.lng, at.lat]});
        }
        return {...battlePreview, targets, arcs};
    }, [battlePreview, visIds]);
    const planArcsFC = useMemo(
        () =>
            preview?.arcs?.length
                ? {
                      type: "FeatureCollection",
                      features: preview.arcs.map((a) => ({
                          type: "Feature",
                          properties: {},
                          geometry: {
                              type: "LineString",
                              coordinates: gcTrail(a.from[0], a.from[1], a.to[0], a.to[1], 1, 18),
                          },
                      })),
                  }
                : EMPTY_FC,
        [preview],
    );
    // Target rings carry `hit` so the layer can draw a target a plan is actually firing
    // on solid, and a live-but-unreached target (out of range / saturated) faint.
    const planTargetsFC = useMemo(
        () =>
            preview?.targets?.length
                ? {
                      type: "FeatureCollection",
                      features: preview.targets.map((t) => ({
                          type: "Feature",
                          properties: {hit: t.hit ? 1 : 0},
                          geometry: {type: "Point", coordinates: [t.lng, t.lat]},
                      })),
                  }
                : EMPTY_FC,
        [preview],
    );
    // Attacker origins — a small dot on each platform the plan commands, marking who
    // fires (`assigned`) versus who's drawn into the plan but holding.
    const planAttackersFC = useMemo(
        () =>
            preview?.attackers?.length
                ? {
                      type: "FeatureCollection",
                      features: preview.attackers.map((u) => ({
                          type: "Feature",
                          properties: {on: u.assigned ? 1 : 0},
                          geometry: {type: "Point", coordinates: [u.lng, u.lat]},
                      })),
                  }
                : EMPTY_FC,
        [preview],
    );

    return {
        backdropFC,
        liveFC,
        falloutFC,
        captureFC,
        mySensors,
        visUnits,
        sees,
        lastSeen,
        radarFC,
        radarEmitters,
        defenseFC,
        popFC,
        ranges,
        cmdLines,
        sailLines,
        planArcsFC,
        planTargetsFC,
        planAttackersFC,
    };
}
