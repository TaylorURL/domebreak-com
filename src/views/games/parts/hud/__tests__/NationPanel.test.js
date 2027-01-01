import {describe, expect, it} from "vitest";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createWorld} from "../../../../../models/worlds/World.js";
import NationPanel from "../NationPanel.jsx";

// Slot 0 is the player, with one city in each status band.
function makeWorld() {
    const w = createWorld({
        mySlot: 0,
        seed: 1,
        nations: [
            {slot: 0, iso: "us", name: "United States"},
            {slot: 1, iso: "ru", name: "Russia"},
        ],
        cities: [
            {id: "us-0", slot: 0, name: "Capital City", state: "DC", cap: true, pop: 5e6, econ: 0.3, lng: -77, lat: 38},
            {
                id: "us-1",
                slot: 0,
                name: "Strained Town",
                state: "NY",
                cap: false,
                pop: 8e6,
                econ: 0.4,
                lng: -74,
                lat: 40,
            },
            {
                id: "us-2",
                slot: 0,
                name: "Critical Burg",
                state: "CA",
                cap: false,
                pop: 4e6,
                econ: 0.2,
                lng: -118,
                lat: 34,
            },
            {id: "us-3", slot: 0, name: "Lost Haven", state: "TX", cap: false, pop: 2e6, econ: 0.1, lng: -95, lat: 29},
            {id: "ru-0", slot: 1, name: "Moscow", state: "", cap: true, pop: 12e6, econ: 0.5, lng: 37, lat: 55},
        ],
    });
    const c = (id) => w.cities.find((x) => x.id === id);
    c("us-1").hp = c("us-1").maxHp * 0.6; // Strained (0.5..0.85)
    c("us-2").hp = c("us-2").maxHp * 0.2; // Critical (<0.5)
    c("us-3").hp = 0;
    c("us-3").alive = false; // Lost
    return w;
}

describe("NationPanel", () => {
    it("test_renders_nation_header_and_stats", () => {
        const w = makeWorld();
        const html = renderToStaticMarkup(
            React.createElement(NationPanel, {world: w, mySlot: 0, myNation: w.nations[0]}),
        );
        expect(html).toContain("United States");
        expect(html).toContain("Industry");
        expect(html).toContain("Territories");
    });

    it("test_shows_every_status_band_and_territory_names", () => {
        const w = makeWorld();
        const html = renderToStaticMarkup(
            React.createElement(NationPanel, {world: w, mySlot: 0, myNation: w.nations[0]}),
        );
        expect(html).toContain("Secure"); // full-hp capital
        expect(html).toContain("Strained");
        expect(html).toContain("Critical");
        expect(html).toContain("Lost"); // dead city
        expect(html).toContain("Capital City");
        expect(html).toContain("Lost Haven");
        expect(html).toContain('aria-label="Capital"'); // capital marker (custom star icon)
    });

    it("test_null_nation_renders_nothing", () => {
        const w = makeWorld();
        const html = renderToStaticMarkup(React.createElement(NationPanel, {world: w, mySlot: 0, myNation: null}));
        expect(html).toBe("");
    });
});
