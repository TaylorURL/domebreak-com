// Checks geoCircle, especially a ring that reaches over a pole and must be closed across it.
import {describe, expect, it} from "vitest";
import {geoCircle} from "../GeodesicUtility.js";
import {haversine} from "../GeodesicUtility.js";

// Even-odd ray cast in planar lng/lat space — the same space the polygon lives in.
function pointInRing(ring, [x, y]) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i],
            [xj, yj] = ring[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}

describe("geoCircle", () => {
    it("test_ordinary_cap_is_a_closed_loop_clear_of_the_poles", () => {
        // A mid-latitude ring well short of the pole stays a simple boundary loop:
        // it closes on itself and never plants a vertex at ±90.
        const ring = geoCircle(0, 20, 2000).geometry.coordinates[0];
        const [first, last] = [ring[0], ring[ring.length - 1]];
        expect(last[0]).toBeCloseTo(first[0], 9); // closed (to fp precision)
        expect(last[1]).toBeCloseTo(first[1], 9);
        expect(ring.every(([, lat]) => Math.abs(lat) < 90)).toBe(true);
    });

    it("test_polar_cap_is_bounded_and_reaches_the_pole", () => {
        // A 4200 km ring at 70N covers the North Pole. Its points must stay within ±180
        // and include the pole.
        const ring = geoCircle(0, 70, 4200).geometry.coordinates[0];
        expect(ring.every(([lng]) => lng >= -180 && lng <= 180)).toBe(true);
        expect(ring.some(([, lat]) => lat === 90)).toBe(true);
    });

    it("test_polar_cap_fills_the_region_it_should", () => {
        // Points within reach must be inside the shape and points beyond it outside,
        // including one past the pole.
        const c = [0, 70],
            km = 4200;
        const ring = geoCircle(c[0], c[1], km).geometry.coordinates[0];
        const near = (pt) => haversine(c[0], c[1], pt[0], pt[1]);
        for (const p of [
            [0, 85],
            [0, 55],
            [90, 78],
        ]) {
            // inside the reach
            expect(near(p)).toBeLessThan(km);
            expect(pointInRing(ring, p)).toBe(true);
        }
        for (const p of [
            [0, 20],
            [180, 68],
        ]) {
            // outside the reach
            expect(near(p)).toBeGreaterThan(km);
            expect(pointInRing(ring, p)).toBe(false);
        }
    });

    it("test_south_polar_cap_reaches_the_south_pole", () => {
        const ring = geoCircle(0, -70, 4200).geometry.coordinates[0];
        expect(ring.some(([, lat]) => lat === -90)).toBe(true);
        expect(pointInRing(ring, [0, -85])).toBe(true);
    });
});
