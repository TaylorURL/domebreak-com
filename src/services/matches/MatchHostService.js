// The host's side of a match: starts the worker that runs it, connects the other players to it and keeps db-lobby
// told that the match is alive. The host plays through a link of their own, exactly like everyone else.
import {acceptPeers} from "./PeerLinkService.js";
import {claimMatch, finishMatch, hostBeat, releaseMatch} from "../lobbies/LobbyService.js";
import {inflate} from "../../utils/matches/WireUtility.js";
import {HOST_STALE_MS} from "../../constants/matches/MatchConstants.js";

const OWN_LINK = "own";

// setup is what Match takes and humans is how many players it seats. Without setup.resume the lobby is still waiting
// for its host, so this claims it.
// Returns the host's own link; its leave() hands the match over, or ends it when nobody else is connected.
export async function startHost({lobbyId, meId, inbox, setup, humans, version}) {
    const worker = new Worker(new URL("./MatchWorkerService.js", import.meta.url), {type: "module"});
    const links = new Map(); // link id -> peer link
    let stopAccepting = null;
    let stopped = false;
    let nextId = 0;
    let lastBeatAt = Date.now();
    let onLeft = null;
    let tail = Promise.resolve();

    const own = {
        onmessage: null,
        onclose: null,
        send: (msg) => worker.postMessage({t: "text", id: OWN_LINK, text: JSON.stringify(msg)}),
        close: () => stop(),
        async leave() {
            const left = new Promise((resolve) => {
                onLeft = resolve;
            });
            worker.postMessage({t: "leave", userId: meId});
            const {handover} = await left;
            // Released first, so the others can take over the moment their links close.
            if (handover) await releaseMatch(lobbyId);
            stop();
        },
    };

    function stop() {
        if (stopped) return;
        stopped = true;
        stopAccepting?.();
        for (const link of links.values()) link.close();
        links.clear();
        worker.terminate();
        own.onclose?.();
    }

    async function beat() {
        const seat = await hostBeat(lobbyId);
        if (stopped) return;
        if (seat.error) {
            // Cut off from everyone, so the others may already have a new host. While any of them is still
            // connected here they don't.
            const alone = links.size === 0 && humans > 1;
            if (alone && Date.now() - lastBeatAt > HOST_STALE_MS) stop();
            return;
        }
        lastBeatAt = Date.now();
        if (seat.status === "active" && seat.host !== meId) stop();
    }

    const handlers = {
        data({id, bytes}) {
            if (id !== OWN_LINK) return links.get(id)?.sendBytes(bytes);
            tail = tail.then(async () => {
                const text = await inflate(bytes);
                if (!stopped) own.onmessage?.(JSON.parse(text), text);
            });
        },
        drop({id}) {
            if (id === OWN_LINK) stop();
            else links.get(id)?.close();
        },
        beat,
        finished: ({rows}) => finishMatch(lobbyId, rows),
        left: (msg) => onLeft?.(msg),
    };

    try {
        const matchId = await new Promise((resolve, reject) => {
            worker.onerror = (e) => reject(new Error(`match failed to start: ${e.message || "worker error"}`));
            worker.onmessage = ({data}) => {
                if (data.t === "ready") resolve(data.matchId);
                else handlers[data.t]?.(data);
            };
            worker.postMessage({t: "start", setup, version});
        });
        worker.onerror = () => stop();
        worker.postMessage({t: "open", id: OWN_LINK, userId: meId});
        stopAccepting = acceptPeers(inbox, (link, userId) => {
            if (stopped) return link.close();
            const id = `p${++nextId}`;
            links.set(id, link);
            worker.postMessage({t: "open", id, userId});
            link.ontext = (text) => worker.postMessage({t: "text", id, text});
            link.onbuffered = (bytes) => worker.postMessage({t: "buffered", id, bytes});
            link.onclose = () => {
                links.delete(id);
                if (!stopped) worker.postMessage({t: "closed", id});
            };
        });
        if (!setup.resume) {
            const r = await claimMatch(lobbyId, matchId);
            if (r?.error) throw new Error(`could not start the match: ${r.error}`);
        }
        return own;
    } catch (e) {
        stop();
        throw e;
    }
}
