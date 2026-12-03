// Checks that attacking a held city captures it CAPTURE.assaultMult times faster,
// and that the city isn't damaged while it is taken.
import {describe, expect, it} from "vitest";
import {captureTick} from "../Occupation.js";
import {CAPTURE} from "../../../constants/games/GameConstants.js";

// Nation 0 is at war with nation 1, with one infantry unit sitting on 1's city
// and no defenders nearby.
function theatre({targetId = null} = {}) {
    return {
        time: 0,
        events: [],
        nations: [
            {slot: 0, relations: {1: "war"}},
            {slot: 1, relations: {0: "war"}},
        ],
        units: [{id: "u1", slot: 0, type: "infantry", lng: 0, lat: 0, hp: 75, targetId}],
        cities: [{id: "c1", slot: 1, lng: 0, lat: 0, alive: true, state: "Testland", hp: 100, capture: null}],
    };
}

describe("infantry city capture", () => {
    it("test_hold_accrues_base_rate", () => {
        const w = theatre();
        captureTick(w, 1);
        expect(w.cities[0].capture.slot).toBe(0);
        expect(w.cities[0].capture.progress).toBeCloseTo(1 / CAPTURE.captureSec, 6);
        expect(w.cities[0].capture.assault).toBe(false);
    });

    it("test_assault_multiplies_capture_rate", () => {
        const w = theatre({targetId: "c1"});
        captureTick(w, 1);
        expect(w.cities[0].capture.assault).toBe(true);
        expect(w.cities[0].capture.progress).toBeCloseTo(CAPTURE.assaultMult / CAPTURE.captureSec, 6);
    });

    it("test_assault_is_strictly_faster_than_holding", () => {
        const hold = theatre();
        const assault = theatre({targetId: "c1"});
        captureTick(hold, 1);
        captureTick(assault, 1);
        expect(assault.cities[0].capture.progress).toBeGreaterThan(hold.cities[0].capture.progress);
    });

    it("test_assault_does_not_raze_the_city", () => {
        // The whole point: attacking the city accelerates the flip, it must not
        // destroy the objective. captureTick never touches city HP or aliveness.
        const w = theatre({targetId: "c1"});
        captureTick(w, 1);
        expect(w.cities[0].alive).toBe(true);
        expect(w.cities[0].hp).toBe(100);
    });
});
