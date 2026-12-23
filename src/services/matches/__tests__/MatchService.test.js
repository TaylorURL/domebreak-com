// A match from start to finish: building the world, the opening pause, commands, reconnects, closing empty
// matches and saving results.
import {readFileSync} from "node:fs";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {Match} from "../MatchService.js";
import {unpack} from "../../../models/matches/Snapshot.js";

const readJSON = (path) => JSON.parse(readFileSync(new URL(`../../../../public/${path}`, import.meta.url), "utf8"));
const data = {cities: readJSON("data/cities.json"), countries: readJSON("data/countries.json"), cityRegion: null};

const roster = () => [
    {userId: "u0", username: "P0", iso: "US", ready: true},
    {userId: "u1", username: "P1", iso: "RU", ready: false},
];
const fakeLink = () => ({
    readyState: 1,
    OPEN: 1,
    bufferedAmount: 0,
    sent: [],
    send(p) {
        this.sent.push(p);
    },
    close() {},
});

let live = [];
const mk = (onFinished) => {
    // Opening grace is on by default (playerGraceSec: 45); these tests declare war
    // at t=0 to exercise routing/gating, so switch it off for the fixture world.
    const m = new Match({
        lobbyId: "L",
        roster: roster(),
        rules: {playerGraceSec: 0},
        data,
        onFinished,
        // Short enough to skip past while the opening pause still holds the world still.
        reconnectGraceS: 1,
        abandonGraceS: 2,
    });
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

describe("Match construction", () => {
    it("test_each_player_gets_a_world_slot_and_the_full_world_is_built", () => {
        const m = mk();
        expect(m.players).toHaveLength(2);
        for (const p of m.players) expect(typeof p.slot).toBe("number");
        expect(m.players[0].slot).not.toBe(m.players[1].slot); // distinct nations
        expect(m.world.nations.length).toBeGreaterThan(2); // whole world, not just the two
        expect(m.world.meta.mode).toBe("online");
        expect(m.world.speed).toBe(1); // online is locked to 1x
    });

    it("test_ready_players_are_human_unready_players_stay_ai_until_they_connect", () => {
        const m = mk();
        const nation = (slot) => m.world.nations.find((n) => n.slot === slot);
        expect(nation(m.players[0].slot).isAi).toBe(false); // u0 readied
        expect(nation(m.players[1].slot).isAi).toBe(true); // u1 did not
    });

    it("test_opens_on_a_countdown_freeze", () => {
        const m = mk();
        expect(m.world.paused).toBe(true);
        expect(m.world.startsIn).toBeGreaterThan(0);
    });
});

describe("Match.command gating", () => {
    it("test_unknown_command_is_rejected", () => {
        expect(mk().command(0, "selfDestruct", [])).toEqual({error: "unknown command"});
    });

    it("test_no_commands_once_the_war_is_over", () => {
        const m = mk();
        m.world.over = true;
        expect(m.command(m.players[0].slot, "declareWar", [0])).toEqual({error: "the war is over"});
    });

    it("test_a_valid_command_routes_with_the_sender_slot", () => {
        const m = mk();
        const [a, b] = m.players;
        const r = m.command(a.slot, "declareWar", [b.slot]);
        expect(r).toEqual({ok: true});
        expect(m.world.nations.find((n) => n.slot === a.slot).relations[b.slot]).toBe("war");
    });
});

describe("recordAck — prediction reconciliation acks", () => {
    it("test_snapshot_carries_the_last_acked_seq_per_slot", () => {
        const m = mk();
        const link = fakeLink();
        m.attach("u0", link);
        const slot = m.players[0].slot;
        m.recordAck(slot, 7);
        link.sent.length = 0;
        m.broadcastSnapshot();
        const snap = JSON.parse(link.sent.at(-1));
        expect(snap.t).toBe("snap");
        expect(snap.acks[slot]).toBe(7);
    });

    it("test_ack_only_advances_and_ignores_null", () => {
        const m = mk();
        m.recordAck(0, 3);
        m.recordAck(0, 2); // stale/out-of-order — must not regress
        m.recordAck(0, null);
        expect(m.acks[0]).toBe(3);
    });
});

describe("broadcastSnapshot — per-link backpressure", () => {
    it("test_a_link_that_cannot_drain_is_skipped_but_others_still_receive", () => {
        // A slow link skips snapshots until it catches up, the fast one keeps getting them, and chat reaches both.
        const m = mk();
        const fast = fakeLink(),
            slow = fakeLink();
        m.attach("u0", fast);
        m.attach("u1", slow);
        slow.bufferedAmount = 64 * 1024 * 1024; // hopelessly backed up
        fast.sent.length = slow.sent.length = 0;
        m.broadcastSnapshot();
        expect(JSON.parse(fast.sent.at(-1)).t).toBe("snap");
        expect(slow.sent).toHaveLength(0);
        m.chat(m.players[0].slot, "still with us?");
        expect(JSON.parse(slow.sent.at(-1)).t).toBe("chat");
        slow.bufferedAmount = 0; // drained — snapshots resume on the next sweep
        m.broadcastSnapshot();
        expect(JSON.parse(slow.sent.at(-1)).t).toBe("snap");
    });
});

describe("attach / detach — reconnect grace and AI stewardship", () => {
    it("test_attach_takes_the_nation_back_from_the_ai", () => {
        const m = mk();
        const p = m.players[1]; // started AI (unready)
        const link = fakeLink();
        expect(m.attach("u1", link)).toBeTruthy();
        expect(m.world.nations.find((n) => n.slot === p.slot).isAi).toBe(false);
    });

    it("test_detach_hands_the_nation_to_the_ai_after_the_grace_window_and_records_a_quit", () => {
        const m = mk();
        const p = m.players[0];
        m.attach("u0", fakeLink());
        m.detach(p.slot);
        vi.advanceTimersByTime(1100); // past RECONNECT_GRACE_S (1s) — world stays frozen, no stepping
        expect(m.world.nations.find((n) => n.slot === p.slot).isAi).toBe(true);
        expect(m.quit.has("u0")).toBe(true);
    });
});

describe("walkover — a PvP match ends when only one human is left connected", () => {
    it("test_the_reaper_stays_armed_until_both_humans_are_connected", () => {
        const m = mk();
        m.attach("u0", fakeLink());
        expect(m.reapTimer).not.toBeNull(); // one short — armed for the walkover
        m.attach("u1", fakeLink());
        expect(m.reapTimer).toBeNull(); // both present — nothing to reap
    });

    it("test_dropping_to_the_last_connected_human_ends_the_game_with_them_as_winner", () => {
        let finished = null;
        const m = mk((x) => {
            finished = x;
        });
        m.attach("u0", fakeLink());
        m.attach("u1", fakeLink());
        m.detach(m.players[1].slot); // u1 leaves; u0 is the sole survivor
        vi.advanceTimersByTime(2100); // past ABANDON_GRACE_S (2s)
        expect(m.reported).toBe(true);
        expect(finished).toBe(m);
        expect(m.world.over).toBe(true);
        expect(m.world.winnerSlot).toBe(m.players[0].slot); // the one still connected wins
        expect(m.quit.has("u1")).toBe(true); // the one who left is a quit
        expect(m.quit.has("u0")).toBe(false); // the winner did not quit
    });

    it("test_a_reconnect_within_grace_keeps_the_match_alive", () => {
        const m = mk();
        m.attach("u0", fakeLink());
        m.attach("u1", fakeLink());
        m.detach(m.players[1].slot);
        vi.advanceTimersByTime(1000); // within ABANDON_GRACE_S
        m.attach("u1", fakeLink()); // u1 returns before the walkover fires
        vi.advanceTimersByTime(2100); // past the original grace
        expect(m.reported).toBe(false); // both present again — never reaped
    });
});

describe("abandon reaper — closes the match when nobody connects", () => {
    it("test_a_match_no_one_dials_into_is_reaped_and_its_humans_recorded_as_quit", () => {
        let finished = null;
        const m = mk((x) => {
            finished = x;
        });
        expect(m.reported).toBe(false);
        vi.advanceTimersByTime(2100); // past ABANDON_GRACE_S (2s)
        expect(m.reported).toBe(true);
        expect(finished).toBe(m);
        expect(m.quit.has("u0")).toBe(true);
        expect(m.quit.has("u1")).toBe(true);
    });

    it("test_rereporting_is_idempotent", () => {
        let n = 0;
        const m = mk(() => {
            n++;
        });
        m.finish();
        m.finish();
        expect(n).toBe(1);
    });
});

describe("result rows — the host is the authority on outcomes", () => {
    it("test_quit_players_are_recorded_as_quit", () => {
        const m = mk();
        vi.advanceTimersByTime(2100); // reaped -> both quit
        const rows = m.resultRows();
        expect(rows).toHaveLength(2);
        for (const r of rows) {
            expect(r.result).toBe("quit");
            expect(r.mode).toBe("online");
            expect(r.match_id).toBe(m.id);
        }
    });

    it("test_winner_and_losers_are_scored_from_winnerSlot", () => {
        const m = mk();
        m.world.winnerSlot = m.players[0].slot; // u0 wins
        const byUser = Object.fromEntries(m.resultRows().map((r) => [r.user_id, r.result]));
        expect(byUser.u0).toBe("win");
        expect(byUser.u1).toBe("loss");
    });

    it("test_an_eliminated_player_who_left_is_a_loss_not_a_quit", () => {
        // Being wiped out is a defeat; leaving afterward must not launder it into a
        // quit. u1's nation is dead and u1 is in the quit set — the row is a loss.
        const m = mk();
        m.quit.add("u1");
        m.world.nations.find((n) => n.slot === m.players[1].slot).alive = false;
        const byUser = Object.fromEntries(m.resultRows().map((r) => [r.user_id, r.result]));
        expect(byUser.u1).toBe("loss"); // eliminated outranks the quit flag
        expect(byUser.u0).toBe("loss"); // still alive, not the winner, never quit
    });
});

// The AI's caches must be left out of the snapshot sent to players (no client reads them), and the host
// must keep its own copies.
describe("snapshot payload", () => {
    const CACHES = ["_aiStats", "_aiStatsAt", "_capPos", "_capPosAt", "_startOwner"];

    it("test_omits_the_hosts_own_memo_caches_without_disturbing_them", () => {
        const m = mk();
        const link = fakeLink();
        m.attach("u0", link);
        // Stand in for a tick having populated the caches.
        for (const k of CACHES) m.world[k] = {marker: k};
        m.broadcastSnapshot();
        const sent = link.sent.map((p) => JSON.parse(p)).filter((x) => x.t === "snap");
        expect(sent.length).toBeGreaterThan(0);
        const world = sent[sent.length - 1].world;
        for (const k of CACHES) expect(world[k]).toBeUndefined();
        // The world itself still carries them for the next tick to reuse.
        for (const k of CACHES) expect(m.world[k]).toEqual({marker: k});
    });

    it("test_still_ships_the_state_clients_actually_render", () => {
        const m = mk();
        const link = fakeLink();
        m.attach("u0", link);
        m.broadcastSnapshot();
        const snap = JSON.parse(link.sent.filter((p) => p.includes('"t":"snap"')).pop());
        const world = unpack(snap, {});
        expect(world.cities).toHaveLength(m.world.cities.length);
        expect(Array.isArray(world.units)).toBe(true);
        expect(Array.isArray(world.nations)).toBe(true);
        expect(typeof world.time).toBe("number");
    });
});
