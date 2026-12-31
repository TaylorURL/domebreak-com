import {describe, expect, it} from "vitest";
import {createWorld} from "../../../models/worlds/World.js";
import {headline, unitPhrase} from "../NewsHeadlineUtility.js";

describe("headline", () => {
    const w = createWorld({
        mySlot: 0,
        seed: 1,
        nations: [
            {slot: 0, iso: "us", name: "United States"},
            {slot: 1, iso: "ru", name: "Russia"},
        ],
        cities: [
            {id: "us-0", slot: 0, name: "Capital City", state: "DC", cap: true, pop: 5e6, econ: 0.3, lng: -77, lat: 38},
            {id: "ru-0", slot: 1, name: "Moscow", state: "", cap: true, pop: 12e6, econ: 0.5, lng: 37, lat: 55},
        ],
    });

    it("test_city_nuke_is_danger", () => {
        const h = headline({type: "destroy", kind: "city", cityId: "ru-0"}, w, 0);
        expect(h.tone).toBe("danger");
        expect(h.text).toContain("Moscow");
    });

    it("test_own_city_loss_is_phrased_as_lost", () => {
        const h = headline({type: "destroy", kind: "city", cityId: "us-0"}, w, 0);
        expect(h.tone).toBe("danger");
        expect(h.text).toMatch(/lost/i);
    });

    it("test_unit_kill_is_alert", () => {
        const h = headline({type: "destroy", kind: "unit", slot: 0}, w, 0);
        expect(h.tone).toBe("alert");
        expect(h.text).toContain("United States");
    });

    it("test_construction_uses_unit_label", () => {
        const h = headline({type: "built", kind: "unit", slot: 1, unit: "battery"}, w, 0);
        expect(h.text).toContain("SAM Battery");
        expect(h.tone).toBe("info");
    });

    it("test_construction_article_follows_the_name_sound", () => {
        const of = (unit) => headline({type: "built", kind: "unit", slot: 1, unit}, w, 0).text;
        expect(of("radar")).toContain("deploys an Early Warning Radar");
        expect(of("aegis")).toContain("deploys an Aegis Ashore");
        expect(of("launcher")).toContain("deploys a TEL");
        expect(of("battery")).toContain("deploys a SAM Battery");
        expect(of("infantry")).toContain("deploys Infantry"); // a mass noun takes none
    });

    it("test_unit_phrase_reads_the_first_sound_not_the_first_letter", () => {
        expect(unitPhrase("Oil Refinery")).toBe("an Oil Refinery");
        expect(unitPhrase("THAAD Battery")).toBe("a THAAD Battery");
        expect(unitPhrase("C-RAM")).toBe("a C-RAM");
        expect(unitPhrase("Artillery")).toBe("Artillery");
    });

    it("test_own_construction_is_good", () => {
        const h = headline({type: "built", kind: "unit", slot: 0, unit: "battery"}, w, 0);
        expect(h.tone).toBe("good");
    });

    it("test_ammo_build_is_ignored", () => {
        expect(headline({type: "built", kind: "ammo", slot: 0, unit: "x"}, w, 0)).toBeNull();
    });

    it("test_war_and_peace", () => {
        expect(headline({type: "war", a: 0, b: 1}, w, 0).tone).toBe("danger");
        expect(headline({type: "peace", a: 0, b: 1}, w, 0).tone).toBe("good");
    });

    it("test_inbound_launch_only_when_targeting_player", () => {
        expect(headline({type: "launch", slot: 1, tgtSlot: 0, seen: [0]}, w, 0).tone).toBe("danger");
        expect(headline({type: "launch", slot: 1, tgtSlot: 1, seen: [1]}, w, 0)).toBeNull();
    });
});
