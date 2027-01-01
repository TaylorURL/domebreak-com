// Keeps one world object for the whole match and copies each snapshot into it, so code
// holding a reference to the world never has to update it. One player hosts the match (MatchHostService.js) and the
// others link straight to them (PeerLinkService.js). When the host goes, another player takes over from the last snapshot.
import {dialPeer, openInbox} from "./PeerLinkService.js";
import {startHost} from "./MatchHostService.js";
import {fetchLobby, takeOverMatch} from "../lobbies/LobbyService.js";
import {heldRows, unpack} from "../../models/matches/Snapshot.js";
import {PREDICT_TTL_MS, absorb, reconcile} from "../../utils/matches/PredictionUtility.js";
import {compareVersions} from "../../utils/versions/VersionUtility.js";
import {CHAT_MAX_LEN} from "../../constants/matches/MatchConstants.js";

const CLIENT_VERSION = __APP_VERSION__; // the host needs an exact match, see VersionUtility.js
const HELLO_TIMEOUT_MS = 10_000;
const JOIN_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1500;
// How long a dropped player keeps trying. Same as RECONNECT_GRACE_S, after which the AI has their nation.
const RECONNECT_MS = 60_000;
// Snapshots come five times a second, so this much silence means the host is gone.
const SILENCE_MS = 6000;
// Rolling player-chat log retained on the client (the host keeps none).
const CHAT_HISTORY = 100;

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// The message stays short for players; .details holds the technical part the error
// screen can show and copy.
function tagError(err, details) {
    err.details = [err.details, details].filter(Boolean).join("\n");
    return err;
}
function formatDetails(fields) {
    return Object.entries(fields)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
        .join("\n");
}

function refusal(msg, matchId) {
    const details = formatDetails({
        phase: "hello",
        matchId,
        clientVersion: CLIENT_VERSION,
        hostVersion: msg.required,
        refused: msg.error,
    });
    const err = tagError(new Error(`host refused: ${msg.error}`), details);
    err.refused = true;
    if (msg.error === "version") {
        // Only an older build can fix this by updating; a newer one has met a host who is behind.
        err.code = compareVersions(msg.required, CLIENT_VERSION) > 0 ? "version" : "host-version";
        err.required = msg.required;
    }
    return err;
}

// Resolves once a host accepts this player and sends the initial world. `lobby` is a fetchLobby row and `data` is
// what loadGameData returns. onRejoin(true) fires when the link drops and onRejoin(false) once it is back;
// onClose("lost", details) fires when it stays down.
export async function connectMatch({lobby: joined, meId, data, onOver, onClose, onRejoin}) {
    // Read again, since a retry may find another player hosting.
    const lobby = (await fetchLobby(joined.id)) ?? joined;
    const inbox = await openInbox(lobby.id);
    const client = {
        world: null,
        slot: null,
        players: [],
        chat: [], // received chat lines [{id, slot, username, text, ts}], oldest first
        connected: false,
        _link: null,
        _closed: false,
        _forceRender: null, // wired up by useGameSession for instant snapshot renders
        _reapply: null, // wired up by useGameSession to replay in-flight commands
        _onChat: null, // wired up by ChatBox for instant message renders
        _seq: 0, // monotonic command id for prediction reconciliation
        _pending: [], // sent-but-unacked commands [{seq, name, args, exp}], replayed over each snapshot
        send(name, args) {
            // With the link down the command is dropped, so the next snapshot
            // undoes its local effect.
            if (!this.connected) return null;
            const seq = ++this._seq;
            this._pending.push({seq, name, args, exp: Date.now() + PREDICT_TTL_MS});
            this._link.send({t: "cmd", name, args, seq});
            return seq;
        },
        sendChat(text) {
            const t = String(text ?? "")
                .trim()
                .slice(0, CHAT_MAX_LEN);
            if (t && this.connected) this._link.send({t: "chat", text: t});
        },
        async close() {
            if (this._closed) return;
            this._closed = true;
            clearInterval(watchdog);
            // A hosting player hands the match over before leaving.
            await (this._link?.leave?.() ?? this._link?.close());
            inbox.close();
        },
    };

    let matchId = lobby.match_id;
    let startedAt = null;
    let held = {}; // city and nation lists as the host last sent them, for a takeover
    let shown = {}; // the same lists inside client.world, which local prediction changes
    let lastSnapshot = null; // text of the newest snapshot, untouched by local prediction
    let lastHeardAt = Date.now();
    let recovering = false;
    let chatSeq = 0; // stable per-message id for React keys, survives reconnects

    const applyWorld = (world, acks) => {
        if (client.world) {
            absorb(client.world, world, client.slot);
            reconcile(client, acks?.[client.slot]);
        } else {
            client.world = world;
            client.world.mySlot = client.slot;
        }
        client._forceRender?.();
    };

    const receive = (msg, text) => {
        lastHeardAt = Date.now();
        if (msg.t === "init") {
            matchId = msg.matchId;
            startedAt = msg.startedAt;
            client.slot = msg.slot;
            client.players = msg.players || [];
            shown = heldRows(msg.world);
            held = structuredClone(shown);
            lastSnapshot = null;
            applyWorld(msg.world, msg.acks);
        } else if (msg.t === "snap") {
            if (!client.world) return;
            lastSnapshot = text;
            unpack({rows: structuredClone(msg.rows)}, held);
            applyWorld(unpack(msg, shown), msg.acks);
        } else if (msg.t === "chat") {
            client.chat.push({
                id: ++chatSeq,
                slot: msg.slot,
                username: msg.username,
                text: String(msg.text ?? ""),
                ts: msg.ts,
            });
            if (client.chat.length > CHAT_HISTORY) client.chat.splice(0, client.chat.length - CHAT_HISTORY);
            client._onChat?.();
        } else if (msg.t === "over") {
            applyWorld(msg.world, msg.acks);
            onOver?.(msg.winnerSlot);
        }
    };

    // Introduces this player on a fresh link and waits for the world.
    const enter = (link) =>
        new Promise((resolve, reject) => {
            const fail = (e) => {
                clearTimeout(timer);
                link.onclose = null;
                link.close();
                reject(e);
            };
            const timer = setTimeout(
                () => fail(tagError(new Error("host did not answer"), formatDetails({phase: "hello", matchId}))),
                HELLO_TIMEOUT_MS,
            );
            link.onclose = () =>
                fail(tagError(new Error("link closed while joining"), formatDetails({phase: "hello", matchId})));
            link.onmessage = (msg, text) => {
                if (msg.t === "err") return fail(refusal(msg, matchId));
                receive(msg, text);
                if (msg.t !== "init") return;
                clearTimeout(timer);
                client._link = link;
                client.connected = true;
                link.onmessage = receive;
                link.onclose = () => void recover();
                resolve();
            };
            link.send({t: "hello", matchId, v: CLIENT_VERSION});
        });

    const host = (setup, humans) =>
        startHost({
            lobbyId: lobby.id,
            meId,
            inbox,
            setup: {lobbyId: lobby.id, ...setup},
            humans,
            version: CLIENT_VERSION,
        });

    // The world to carry on from: the last snapshot as sent, since prediction has moved client.world past it.
    const resumeSetup = () => {
        const world = lastSnapshot ? unpack(JSON.parse(lastSnapshot), held) : structuredClone(client.world);
        return {resume: {matchId, startedAt, players: client.players, world}};
    };

    async function recover() {
        client.connected = false;
        if (client._closed || recovering) return;
        // Once the war is over there is nothing to return to; the results stay on screen.
        if (client.world.over) return;
        recovering = true;
        client.world.paused = true; // hold still instead of predicting on alone
        onRejoin?.(true);
        const until = Date.now() + RECONNECT_MS;
        let reason = "no answer";
        while (!client._closed && Date.now() < until) {
            try {
                const seat = await takeOverMatch(lobby.id);
                if (client._closed) return;
                if (seat.error) throw new Error(seat.error);
                if (seat.status !== "active") {
                    reason = "the match has ended";
                    break;
                }
                const link =
                    seat.host === meId
                        ? await host(resumeSetup(), client.players.length)
                        : await dialPeer(inbox, seat.host);
                await enter(link);
                recovering = false;
                if (client._closed) return void (link.leave?.() ?? link.close());
                onRejoin?.(false);
                return;
            } catch (e) {
                reason = [e?.message || String(e), e?.details].filter(Boolean).join("\n");
                if (e?.refused) break;
                await pause(RETRY_DELAY_MS);
            }
        }
        recovering = false;
        onRejoin?.(false);
        if (!client._closed) onClose?.("lost", formatDetails({phase: "reconnect", matchId, reason}));
    }

    // A link can go silent long before the browser gives up on it.
    const watchdog = setInterval(() => {
        if (!client.connected || client.world.over || Date.now() - lastHeardAt < SILENCE_MS) return;
        const link = client._link;
        link.onclose = null;
        link.close();
        void recover();
    }, 1000);

    try {
        if (lobby.status === "starting" && lobby.host === meId) {
            const setup = {roster: lobby.members, rules: lobby.rules, data};
            await enter(await host(setup, lobby.members.length));
        } else {
            for (let attempt = 1; ; attempt++) {
                try {
                    // The host can change between tries.
                    const row = attempt === 1 ? lobby : await fetchLobby(lobby.id);
                    await enter(await dialPeer(inbox, row?.host ?? lobby.host));
                    break;
                } catch (e) {
                    if (e?.refused || attempt === JOIN_ATTEMPTS) throw tagError(e, formatDetails({attempts: attempt}));
                    await pause(RETRY_DELAY_MS);
                }
            }
        }
        return client;
    } catch (e) {
        clearInterval(watchdog);
        inbox.close();
        throw e;
    }
}
