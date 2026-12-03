// Keeps one world object for the whole match and copies each snapshot into it, so code
// holding a reference to the world never has to update it.
const HELLO_TIMEOUT_MS = 4000;
// The server needs an exact version match (see VersionUtility.js). __APP_VERSION__ comes
// from Vite and is missing in tests, which never open a socket.
const CLIENT_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.0.0";
const RECONNECT_ATTEMPTS = 5;
const RECONNECT_DELAY_MS = 2000;
// Rolling player-chat log retained on the client (the server keeps none).
const CHAT_HISTORY = 100;
// Courtesy cap on outgoing chat; the server enforces the same bound
// (CHAT_MAX_LEN in server/services/matches/MatchService.js).
const CHAT_MAX_LEN = 240;

// The message stays short for players; .details holds the technical part the error
// screen can show and copy.
function tagError(err, details) {
    if (err && typeof err === "object") err.details = details;
    return err;
}
function formatDetails(fields) {
    return Object.entries(fields)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
        .join("\n");
}

// Copies the snapshot into the same object: missing keys are removed and mySlot is set again.
export function absorb(target, snapshot, mySlot) {
    for (const k of Object.keys(target)) {
        if (!(k in snapshot)) delete target[k];
    }
    Object.assign(target, snapshot);
    target.mySlot = mySlot;
}

// Commands the server hasn't applied yet are replayed on each snapshot so actions don't
// flicker back. Unconfirmed ones expire after PREDICT_TTL_MS, or replayed buys drain points.
export const PREDICT_TTL_MS = 1200; // real time, not a snapshot count, since snapshot rates vary

export function reconcile(client, ack, now = Date.now()) {
    client._pending = client._pending.filter((c) => (ack == null || c.seq > ack) && c.exp > now);
    client._reapply?.();
}

function dial(url, timeoutMs) {
    return new Promise((resolve, reject) => {
        let ws;
        try {
            ws = new WebSocket(url);
        } catch (e) {
            return reject(
                tagError(new Error(`bad WebSocket URL: ${url}`), formatDetails({url, cause: e?.message || String(e)})),
            );
        }
        const t = setTimeout(() => {
            try {
                ws.close();
            } catch {
                /* already gone */
            }
            reject(
                tagError(
                    new Error(`connect timeout (${timeoutMs}ms) — ${url}`),
                    formatDetails({url, phase: "dial", timeoutMs}),
                ),
            );
        }, timeoutMs);
        ws.onopen = () => {
            clearTimeout(t);
            resolve(ws);
        };
        ws.onerror = () => {
            clearTimeout(t);
            reject(tagError(new Error(`connect failed — ${url}`), formatDetails({url, phase: "dial"})));
        };
    });
}

async function dialAny(urls) {
    if (!urls?.length) {
        throw tagError(new Error("no server URL advertised"), formatDetails({phase: "dial", urls: "[]"}));
    }
    const attempts = [];
    for (const url of urls) {
        try {
            return await dial(url, HELLO_TIMEOUT_MS);
        } catch (e) {
            attempts.push(`  - ${url}: ${e?.message || e}`);
        }
    }
    throw tagError(
        new Error(`no server reachable (${urls.length} URL${urls.length === 1 ? "" : "s"} tried)`),
        formatDetails({phase: "dial", tried: `\n${attempts.join("\n")}`}),
    );
}

// Resolves once the server accepts the hello and sends the initial world.
// getJwt is called on every (re)connect so refreshed tokens are always used.
export function connectMatch({urls, matchId, getJwt, onOver, onClose}) {
    return new Promise((resolve, reject) => {
        const client = {
            world: null,
            slot: null,
            players: [],
            chat: [], // received chat lines [{id, slot, username, text, ts}], oldest first
            connected: false,
            _ws: null,
            _closed: false,
            _forceRender: null, // wired up by useGameSession for instant snapshot renders
            _reapply: null, // wired up by useGameSession to replay in-flight commands
            _onChat: null, // wired up by ChatBox for instant message renders
            _seq: 0, // monotonic command id for prediction reconciliation
            _pending: [], // sent-but-unacked commands [{seq, name, args, exp}], replayed over each snapshot
            send(name, args) {
                // With the socket down the command is dropped, so the next snapshot
                // undoes its local effect.
                if (this._ws?.readyState === WebSocket.OPEN) {
                    const seq = ++this._seq;
                    this._pending.push({seq, name, args, exp: Date.now() + PREDICT_TTL_MS});
                    this._ws.send(JSON.stringify({t: "cmd", name, args, seq}));
                    return seq;
                }
                return null;
            },
            sendChat(text) {
                const t = String(text ?? "")
                    .trim()
                    .slice(0, CHAT_MAX_LEN);
                if (!t) return;
                if (this._ws?.readyState === WebSocket.OPEN) {
                    this._ws.send(JSON.stringify({t: "chat", text: t}));
                }
            },
            close() {
                this._closed = true;
                try {
                    this._ws?.close(1000, "leaving");
                } catch {
                    /* already gone */
                }
            },
        };

        let resolved = false;
        let lastCloseInfo = null; // {code, reason} from the most recent ws close
        let chatSeq = 0; // stable per-message id for React keys, survives reconnects

        const attach = async () => {
            const ws = await dialAny(urls);
            client._ws = ws;
            const jwt = await getJwt();
            if (!jwt) {
                try {
                    ws.close();
                } catch {
                    /* gone */
                }
                throw tagError(
                    new Error("no auth session"),
                    formatDetails({
                        phase: "hello",
                        matchId,
                        cause: "getJwt() returned an empty token — session expired?",
                    }),
                );
            }
            ws.onmessage = (ev) => {
                let msg;
                try {
                    msg = JSON.parse(ev.data);
                } catch {
                    return;
                }
                if (msg.t === "init") {
                    client.slot = msg.slot;
                    client.players = msg.players || [];
                    if (client.world) {
                        absorb(client.world, msg.world, msg.slot);
                        reconcile(client, msg.acks?.[msg.slot]);
                    } else {
                        client.world = msg.world;
                        client.world.mySlot = msg.slot;
                    }
                    client.connected = true;
                    if (!resolved) {
                        resolved = true;
                        resolve(client);
                    }
                    client._forceRender?.();
                } else if (msg.t === "snap") {
                    if (client.world) {
                        absorb(client.world, msg.world, client.slot);
                        reconcile(client, msg.acks?.[client.slot]);
                    }
                    client._forceRender?.();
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
                    if (client.world) {
                        absorb(client.world, msg.world, client.slot);
                        reconcile(client, msg.acks?.[client.slot]);
                    }
                    client._forceRender?.();
                    onOver?.(msg.winnerSlot);
                } else if (msg.t === "err") {
                    if (!resolved) {
                        resolved = true;
                        if (msg.error === "version") {
                            // Outdated build: reject with a structured error the app
                            // maps to the update prompt instead of the generic overlay.
                            const err = tagError(
                                new Error("update required"),
                                formatDetails({
                                    phase: "hello",
                                    matchId,
                                    url: ws.url,
                                    clientVersion: CLIENT_VERSION,
                                    requiredVersion: msg.required,
                                }),
                            );
                            err.code = "version";
                            err.required = msg.required;
                            reject(err);
                        } else {
                            reject(
                                tagError(
                                    new Error(`server rejected: ${msg.error}`),
                                    formatDetails({phase: "hello", matchId, url: ws.url, serverError: msg.error}),
                                ),
                            );
                        }
                    }
                    client._closed = true;
                    try {
                        ws.close();
                    } catch {
                        /* gone */
                    }
                }
            };
            ws.onclose = async (ev) => {
                lastCloseInfo = {code: ev?.code, reason: ev?.reason || ""};
                client.connected = false;
                if (client._closed) return onClose?.("left");
                for (let i = 0; i < RECONNECT_ATTEMPTS && !client._closed; i++) {
                    await new Promise((r) => setTimeout(r, RECONNECT_DELAY_MS));
                    try {
                        await attach();
                        return;
                    } catch {
                        /* next attempt */
                    }
                }
                onClose?.(
                    "lost",
                    formatDetails({
                        phase: "reconnect",
                        matchId,
                        attempts: RECONNECT_ATTEMPTS,
                        wsCloseCode: lastCloseInfo?.code,
                        wsCloseReason: lastCloseInfo?.reason || undefined,
                    }),
                );
            };
            ws.send(JSON.stringify({t: "hello", jwt, matchId, v: CLIENT_VERSION}));
        };

        attach().catch((e) => {
            if (!resolved) {
                resolved = true;
                reject(e);
            }
        });
    });
}
