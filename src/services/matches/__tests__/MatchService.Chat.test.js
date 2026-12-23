// Chat reaches every player with the sender's slot and name, text is trimmed and capped, and the burst limit
// drops one player's flood without affecting the others.
import {readFileSync} from "node:fs";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {Match} from "../MatchService.js";

const readJSON = (path) => JSON.parse(readFileSync(new URL(`../../../../public/${path}`, import.meta.url), "utf8"));
const data = {cities: readJSON("data/cities.json"), countries: readJSON("data/countries.json"), cityRegion: null};

const roster = () => [
    {userId: "u0", username: "P0", iso: "US", ready: true},
    {userId: "u1", username: "P1", iso: "RU", ready: true},
];
const fakeLink = () => ({
    readyState: 1,
    OPEN: 1,
    sent: [],
    send(p) {
        this.sent.push(p);
    },
    close() {},
});
const chats = (link) => link.sent.map((p) => JSON.parse(p)).filter((m) => m.t === "chat");

let live = [];
const mk = () => {
    const m = new Match({lobbyId: "L", roster: roster(), rules: {playerGraceSec: 0}, data});
    live.push(m);
    return m;
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    for (const m of live) {
        try {
            m.dispose();
        } catch {
            /* already gone */
        }
    }
    live = [];
    vi.useRealTimers();
});

describe("Match.chat", () => {
    it("test_a_message_broadcasts_to_every_connected_player_with_the_roster_username", () => {
        const m = mk();
        const a = fakeLink(),
            b = fakeLink();
        m.attach("u0", a);
        m.attach("u1", b);
        m.chat(m.players[0].slot, "  hello there  ");
        for (const link of [a, b]) {
            const got = chats(link);
            expect(got).toHaveLength(1);
            expect(got[0]).toMatchObject({slot: m.players[0].slot, username: "P0", text: "hello there"});
            expect(typeof got[0].ts).toBe("number");
        }
    });

    it("test_empty_non_string_and_non_player_input_is_dropped", () => {
        const m = mk();
        const a = fakeLink();
        m.attach("u0", a);
        m.chat(m.players[0].slot, "   ");
        m.chat(m.players[0].slot, {evil: true});
        m.chat(m.players[0].slot, null);
        m.chat(-1, "not a player slot");
        expect(chats(a)).toHaveLength(0);
    });

    it("test_overlong_text_is_capped", () => {
        const m = mk();
        const a = fakeLink();
        m.attach("u0", a);
        m.chat(m.players[0].slot, "x".repeat(1000));
        expect(chats(a)[0].text).toHaveLength(240);
    });

    it("test_a_flood_is_limited_per_slot_and_recovers_after_the_window", () => {
        const m = mk();
        const a = fakeLink();
        m.attach("u0", a);
        for (let i = 0; i < 10; i++) m.chat(m.players[0].slot, `msg ${i}`);
        expect(chats(a)).toHaveLength(5); // burst cap
        m.chat(m.players[1].slot, "still fine"); // the other player is unaffected
        expect(chats(a)).toHaveLength(6);
        vi.advanceTimersByTime(5100); // rolling window elapses
        m.chat(m.players[0].slot, "back");
        expect(chats(a)).toHaveLength(7);
    });

    it("test_chat_still_relays_after_the_war_is_over", () => {
        const m = mk();
        const a = fakeLink();
        m.attach("u0", a);
        m.world.over = true;
        m.chat(m.players[0].slot, "gg");
        expect(chats(a)).toHaveLength(1);
    });
});
