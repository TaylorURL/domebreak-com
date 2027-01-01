// A match with nobody connected must close after the grace period, so an AI-only game can't run
// on unwatched; a match with a player connected must not.
import {readFileSync} from "node:fs";
import {describe, expect, it} from "vitest";
import {Match} from "../MatchService.js";

const readJSON = (path) => JSON.parse(readFileSync(new URL(`../../../../public/${path}`, import.meta.url), "utf8"));
const data = {cities: readJSON("data/cities.json"), countries: readJSON("data/countries.json"), cityRegion: null};

const roster = [
    {userId: "u-human", username: "Player", iso: "US", isBot: false, ready: true},
    {userId: null, username: "Vanguard", iso: "RU", isBot: true, ready: true},
    {userId: null, username: "Reaper", iso: "CN", isBot: true, ready: true},
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe("Match reaper — closes the match when no human is connected", () => {
    it("test_reaps_a_match_nobody_connects_to", async () => {
        let finished = null;
        const m = new Match({lobbyId: "L1", roster, data, abandonGraceS: 1, onFinished: (x) => (finished = x)});
        expect(m.reported).toBe(false);
        await sleep(1400);
        expect(m.reported).toBe(true);
        expect(finished).toBe(m);
        expect(m.quit.has("u-human")).toBe(true);
        m.dispose();
    }, 3000);

    it("test_holds_while_a_human_is_connected_then_reaps_after_they_leave", async () => {
        let finished = null;
        const m = new Match({lobbyId: "L2", roster, data, abandonGraceS: 1, onFinished: (x) => (finished = x)});
        const fakeLink = {readyState: 1, OPEN: 1, send() {}, close() {}};
        const attached = m.attach("u-human", fakeLink);
        expect(attached).toBeTruthy();
        await sleep(1400);
        expect(m.reported).toBe(false);
        expect(finished).toBe(null);

        m.detach(attached.slot);
        await sleep(1400);
        expect(m.reported).toBe(true);
        m.dispose();
    }, 5000);
});
