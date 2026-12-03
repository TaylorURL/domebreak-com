// One live match: builds the world from the lobby, runs it, applies commands, sends snapshots and saves results.
// A player who drops has a grace period to reconnect; after that the AI takes over and it counts as a quit.
import {randomUUID} from "crypto";
import {createWorld, step} from "../../../src/models/worlds/World.js";
import {buildSetup, GREAT_POWERS} from "../../../src/models/games/NewGame.js";
import {normalizeRules} from "../../../src/models/games/GameRules.js";
import {gameData} from "../game-data/GameDataService.js";
import {COMMANDS} from "./MatchCommandService.js";
import {openingFreeze} from "../../utils/matches/OpeningFreezeUtility.js";
import {
    ABANDON_GRACE_S,
    HARD_MAX_PLAYERS,
    MATCH_START_PAUSE_S,
    RECONNECT_GRACE_S,
    SNAPSHOT_MS,
    TICK_MS,
} from "../../constants/servers/ServerConfig.js";
import {indexBy} from "../../../src/utils/collections/CollectionUtility.js";

// Chat is passed on, not stored: text is trimmed and capped, and a burst limit stops one player flooding it.
// The client caps input at the same length, but this is the limit that counts.
const CHAT_MAX_LEN = 240;
const CHAT_BURST = 5; // messages allowed per rolling window, per slot
const CHAT_WINDOW_MS = 5000;

// A socket with this many bytes still queued skips the snapshot; otherwise a slow socket would fill memory
// and crash the server. The next snapshot replaces it anyway. Chat, init and "over" always send.
const SNAP_MAX_BUFFERED = 4 * 1024 * 1024;

// Server-only caches on the world (about 7% of a snapshot) that no client reads. broadcastSnapshot sets them
// to undefined while it serializes, which is faster than a JSON.stringify replacer and keeps the world's shape.
const SNAP_OMITTED = ["_aiStats", "_aiStatsAt", "_capPos", "_capPosAt", "_startOwner"];

// Roster isos must be valid (city data exists) and unique — substitutions come
// from the great-powers pool so a bad pick never shifts slot assignments.
function resolveIsos(picks) {
    const data = gameData();
    const used = new Set();
    const out = [];
    for (const want of picks) {
        let iso = typeof want === "string" ? want.toUpperCase() : "";
        if (!data.cities[iso]?.length || used.has(iso)) {
            iso = GREAT_POWERS.find((g) => data.cities[g]?.length && !used.has(g));
        }
        used.add(iso);
        out.push(iso);
    }
    return out;
}

export class Match {
    // roster: [{userId, username, iso, isBot, ready}], real players only. A player's slot is their nation's
    // slot in the whole world (GDP order), not their roster index.
    constructor({lobbyId, roster, rules, onFinished}) {
        this.id = randomUUID();
        this.lobbyId = lobbyId;
        this.onFinished = onFinished;
        this.startedAt = new Date().toISOString();
        this.sockets = new Map(); // slot -> ws
        this.acks = {}; // slot -> last command seq applied (for client prediction reconciliation)
        this.chatStamps = new Map(); // slot -> recent chat send times (flood limit)
        this.graceTimers = new Map();
        this.quit = new Set(); // userIds recorded as quit
        this.reported = false;
        this.reapTimer = null; // reaps the match when it goes undermanned

        // Each human needs a warring slot, so the roster is cut to the cap. Only a hand-made lobby row is ever
        // this long.
        if (roster.length > HARD_MAX_PLAYERS) roster = roster.slice(0, HARD_MAX_PLAYERS);
        // Unique, valid nation per player (bad/duplicate picks resolve to a free
        // great power), then build the full world seeded on the first player.
        const isos = resolveIsos(roster.map((r) => r.iso));
        // Rules the lobby authored (SP-only knobs like startSpeed are ignored
        // downstream — online is locked at 1x regardless).
        const matchRules = normalizeRules(rules ?? {});
        // As in single player, activeCount nations are at war and the rest are neutral. Every human is one of
        // them; AI great powers fill the rest, so a half-full lobby still gets a full-sized war.
        const setup = buildSetup(gameData(), isos[0], null, (Math.random() * 1e9) | 0 || 1, {
            activeCount: matchRules.activeCount,
            participantIsos: isos,
            rules: matchRules,
        });
        const slotOfIso = indexBy(
            setup.nations,
            (n) => n.iso,
            (n) => n.slot,
        );
        this.players = roster.map((r, i) => ({...r, iso: isos[i], slot: slotOfIso.get(isos[i])}));
        // A match that starts with 2 or more humans ends by walkover once only one is still connected.
        this.humanCount = this.players.filter((p) => p.userId != null && !p.isBot).length;

        // A player who never readied stays AI until they connect (attach sets isAi=false). All other nations are AI.
        const bySlot = indexBy(this.players, (p) => p.slot);
        setup.nations.forEach((n) => {
            const p = bySlot.get(n.slot);
            n.isAi = p ? p.ready === false : true;
        });
        this.world = createWorld(setup);
        // Online play always runs at 1x: COMMANDS has no speed or pause command. The match starts paused so
        // everyone can load in.
        this.world.speed = 1;
        this.startPauseUntil = Date.now() + MATCH_START_PAUSE_S * 1000;
        const freeze = openingFreeze(Date.now(), this.startPauseUntil);
        this.world.paused = freeze.paused;
        this.world.startsIn = freeze.startsIn; // whole-second countdown shown to players; 0 = live
        this.world.meta = {matchId: this.id, mode: "online"};

        let last = Date.now();
        this.tickTimer = setInterval(() => {
            const now = Date.now();
            const dt = Math.min(0.25, (now - last) / 1000);
            last = now;
            if (this.world.paused) {
                // Count down the opening pause. Nothing can pause an online match again, so this runs only once.
                const state = openingFreeze(now, this.startPauseUntil);
                this.world.paused = state.paused;
                this.world.startsIn = state.startsIn;
                if (state.paused) return;
            }
            if (!this.world.over) step(this.world, dt * this.world.speed);
            if (this.world.over) this.finish();
        }, TICK_MS);
        this.snapTimer = setInterval(() => this.broadcastSnapshot(), SNAPSHOT_MS);
        // Check now so a match nobody joins still gets closed; attach() and detach() check again later.
        this.reapCheck();
    }

    // Closes a match that stays short of players past the grace period, so it can't hold a slot forever.
    // With nobody connected, everyone quit; in a PvP match down to one player, that player wins.
    reapCheck() {
        if (this.reported) return;
        const connected = this.sockets.size;
        const undermanned = connected === 0 || (this.humanCount >= 2 && connected <= 1);
        if (undermanned) this.armReap();
        else this.disarmReap();
    }

    armReap() {
        if (this.reported || this.reapTimer) return;
        this.reapTimer = setTimeout(() => {
            this.reapTimer = null;
            if (this.reported) return;
            const connected = this.sockets.size;
            if (connected === 0) {
                // Abandoned — nobody to crown; every human is recorded as a quit.
                for (const p of this.players) if (p.userId && !p.isBot) this.quit.add(p.userId);
                this.finish();
            } else if (this.humanCount >= 2 && connected <= 1) {
                // Walkover — the lone remaining human wins; everyone who left quits.
                const winner = [...this.sockets.keys()][0];
                for (const p of this.players) if (p.userId && !p.isBot && p.slot !== winner) this.quit.add(p.userId);
                if (!this.world.over) {
                    this.world.over = true;
                    this.world.winnerSlot = winner;
                }
                this.finish();
            }
            // Otherwise enough players returned within the grace — nothing to reap.
        }, ABANDON_GRACE_S * 1000);
    }

    disarmReap() {
        if (this.reapTimer) {
            clearTimeout(this.reapTimer);
            this.reapTimer = null;
        }
    }

    // Bots have userId === null and never call attach(); only human rows are
    // ever looked up here (WebSocket auth always resolves to a real user_id).
    playerByUser(userId) {
        return this.players.find((p) => p.userId === userId);
    }

    attach(userId, ws) {
        const p = this.playerByUser(userId);
        if (!p) return null;
        const old = this.sockets.get(p.slot);
        if (old && old !== ws) {
            try {
                old.close(4000, "superseded");
            } catch {
                /* already gone */
            }
        }
        clearTimeout(this.graceTimers.get(p.slot));
        this.graceTimers.delete(p.slot);
        const nation = this.world.nations.find((n) => n.slot === p.slot);
        if (nation) nation.isAi = false; // back from AI stewardship on reconnect
        this.quit.delete(userId);
        this.sockets.set(p.slot, ws);
        this.reapCheck(); // a human joined — re-evaluate the reaper
        return p;
    }

    detach(slot) {
        this.sockets.delete(slot);
        this.reapCheck(); // a human left — reap if abandoned or down to the last one
        if (this.world.over) return;
        // grace window, then the AI takes the chair and the drop counts as a quit
        this.graceTimers.set(
            slot,
            setTimeout(() => {
                const nation = this.world.nations.find((n) => n.slot === slot);
                if (nation) nation.isAi = true;
                const p = this.players.find((x) => x.slot === slot);
                if (p) this.quit.add(p.userId);
            }, RECONNECT_GRACE_S * 1000),
        );
    }

    command(slot, name, args) {
        const fn = COMMANDS[name];
        if (!fn) return {error: "unknown command"};
        if (this.world.over) return {error: "the war is over"};
        try {
            return fn(this.world, slot, Array.isArray(args) ? args : []) ?? {ok: true};
        } catch (e) {
            return {error: String(e?.message || e)};
        }
    }

    // The next snapshot tells the client its command is applied, so it can drop its prediction. Rejected
    // commands count too, and the number only goes up because messages arrive in order.
    recordAck(slot, seq) {
        if (seq == null) return;
        if (this.acks[slot] == null || seq > this.acks[slot]) this.acks[slot] = seq;
    }

    // Chat still works after the war ends, so players can talk on the results screen. Floods and empty
    // lines are dropped without a reply.
    chat(slot, text) {
        const p = this.players.find((x) => x.slot === slot);
        const clean = typeof text === "string" ? text.trim().slice(0, CHAT_MAX_LEN) : "";
        if (!p || !clean) return;
        const now = Date.now();
        const recent = (this.chatStamps.get(slot) || []).filter((t) => now - t < CHAT_WINDOW_MS);
        if (recent.length >= CHAT_BURST) return;
        recent.push(now);
        this.chatStamps.set(slot, recent);
        this.broadcast({t: "chat", slot, username: p.username, text: clean, ts: now});
    }

    // Fan a JSON message out to every connected player — the shared spine of
    // every server->client push (snapshots, chat, the final result).
    broadcast(msg) {
        const payload = JSON.stringify(msg);
        for (const ws of this.sockets.values()) {
            if (ws.readyState === ws.OPEN) ws.send(payload);
        }
    }

    broadcastSnapshot() {
        const w = this.world;
        const held = SNAP_OMITTED.map((k) => w[k]);
        for (const k of SNAP_OMITTED) w[k] = undefined;
        const payload = JSON.stringify({t: "snap", world: w, acks: this.acks});
        SNAP_OMITTED.forEach((k, i) => {
            w[k] = held[i];
        });
        for (const ws of this.sockets.values()) {
            if (ws.readyState === ws.OPEN && ws.bufferedAmount <= SNAP_MAX_BUFFERED) ws.send(payload);
        }
    }

    initPayload(slot) {
        return JSON.stringify({
            t: "init",
            matchId: this.id,
            slot,
            world: this.world,
            acks: this.acks,
            players: this.players.map((p) => ({slot: p.slot, username: p.username, iso: p.iso, isBot: !!p.isBot})),
        });
    }

    finish() {
        if (this.reported) return;
        this.reported = true;
        this.disarmReap();
        clearInterval(this.tickTimer);
        clearInterval(this.snapTimer);
        for (const t of this.graceTimers.values()) clearTimeout(t);
        this.broadcast({t: "over", winnerSlot: this.world.winnerSlot, world: this.world, acks: this.acks});
        this.onFinished?.(this);
    }

    // One matches row per human (bots get none). A player whose nation was wiped out is a loss, not a quit,
    // even if they disconnected afterward.
    resultRows() {
        return this.players
            .filter((p) => p.userId != null)
            .map((p) => {
                const nation = this.world.nations.find((n) => n.slot === p.slot);
                const eliminated = nation != null && nation.alive === false;
                return {
                    user_id: p.userId,
                    started_at: this.startedAt,
                    result:
                        this.world.winnerSlot === p.slot
                            ? "win"
                            : eliminated
                              ? "loss"
                              : this.quit.has(p.userId)
                                ? "quit"
                                : "loss",
                    nation_iso: p.iso,
                    opponents: this.players.length - 1, // real-player opponents (other belligerents are AI)
                    duration_s: Math.round(this.world.time),
                    mode: "online",
                    match_id: this.id,
                    stats: {},
                };
            });
    }

    dispose() {
        this.disarmReap();
        clearInterval(this.tickTimer);
        clearInterval(this.snapTimer);
        for (const t of this.graceTimers.values()) clearTimeout(t);
        for (const ws of this.sockets.values()) {
            try {
                ws.close(1001, "match disposed");
            } catch {
                /* already gone */
            }
        }
    }
}
