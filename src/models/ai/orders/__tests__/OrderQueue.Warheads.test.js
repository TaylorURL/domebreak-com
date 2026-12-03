// Checks the AI's warhead choice through applyFires: crowded targets can get cluster rounds, while lone
// targets, decap strikes and an empty cluster stock never do.
import {describe, expect, it} from "vitest";
import {UNITS, createWorld, declareWar} from "../../../worlds/World.js";
import {buildFrame, capPositions} from "../../perception/Perception.js";
import {applyFires} from "../OrderQueue.js";

const KANSAS = {lng: -98, lat: 39};
const MOSCOW = {lng: 37.6, lat: 55.75};

// Slot 0 (US) has one silo and every warhead type, and fights slot 1 (RU). Each test supplies RU's
// targets.
function fresh({enemyUnits = [], enemyCities = [], ammo = {standard: 6, cluster: 6, thermo: 6, thermomirv: 6}} = {}) {
    const w = createWorld({
        mySlot: 0,
        seed: 7,
        nations: [
            {slot: 0, name: "Aland", iso: "US", isAi: false, gdp: 5},
            {slot: 1, name: "Bland", iso: "RU", isAi: true, gdp: 5},
        ],
        cities: [
            {id: "a1", slot: 0, name: "A-Cap", state: "KS", cap: 1, pop: 1e6, econ: 1, ...KANSAS},
            {id: "b1", slot: 1, name: "B-Cap", state: "MOW", cap: 1, pop: 1e6, econ: 1, ...MOSCOW},
            ...enemyCities,
        ],
        rules: {playerGraceSec: 0},
    });
    declareWar(w, 0, 1);
    w.units.push({id: "s1", slot: 0, type: "silo", lng: -100, lat: 40, hp: UNITS.silo.hp});
    for (const u of enemyUnits) w.units.push({slot: 1, hp: UNITS[u.type].hp, ...u});
    w.nations[0].ammo = {...ammo};
    return w;
}

function frameFor(w, slot = 0) {
    const unitsBySlot = new Map();
    for (const n of w.nations) unitsBySlot.set(n.slot, []);
    for (const u of w.units) if (u.hp > 0) unitsBySlot.get(u.slot)?.push(u);
    const n = w.nations.find((x) => x.slot === slot);
    return buildFrame(w, n, {unitsBySlot, caps: capPositions(w)});
}

// Task the silo at targetId with the given goal and run the loadout, returning
// the payload it ends up loading.
function loadFor(w, targetId, goal = "attritional") {
    const frame = frameFor(w);
    const solved = {assignments: new Map([["s1", {targetId, foe: 1, goal}]]), holdFoes: new Set()};
    applyFires(w, frame, solved);
    return w.units.find((u) => u.id === "s1").warhead;
}

// A tight knot of RU targets around Moscow — several cities and a unit well
// inside the cluster bus's splash of the aim point.
const POCKET = {
    enemyCities: [
        {id: "b2", slot: 1, name: "B2", state: "MOW", cap: 0, pop: 5e5, econ: 1, lng: 37.6, lat: 55.0},
        {id: "b3", slot: 1, name: "B3", state: "MOW", cap: 0, pop: 5e5, econ: 1, lng: 38.3, lat: 55.9},
        {id: "b4", slot: 1, name: "B4", state: "MOW", cap: 0, pop: 5e5, econ: 1, lng: 37.0, lat: 56.2},
    ],
    enemyUnits: [{id: "ru-silo", type: "silo", lng: 38.0, lat: 55.4}],
};

describe("rollWarhead — cluster is loaded for dense pockets", () => {
    it("test_dense_pocket_draws_cluster", () => {
        const w = fresh(POCKET);
        expect(loadFor(w, "b1", "attritional")).toBe("cluster");
    });

    it("test_lone_target_never_draws_cluster", () => {
        // Nothing nearby, so cluster would be wasted and a regular round is used.
        const w = fresh();
        expect(loadFor(w, "b1", "attritional")).not.toBe("cluster");
    });

    it("test_decap_keeps_massed_yield_not_cluster", () => {
        // Decap strikes never use cluster, even on a crowded capital.
        const w = fresh(POCKET);
        expect(loadFor(w, "b1", "decap")).not.toBe("cluster");
    });

    it("test_no_cluster_when_magazine_is_empty", () => {
        // Same crowded target, but no cluster rounds in stock.
        const w = fresh({...POCKET, ammo: {standard: 6, cluster: 0, thermo: 6, thermomirv: 6}});
        expect(loadFor(w, "b1", "attritional")).not.toBe("cluster");
    });
});
