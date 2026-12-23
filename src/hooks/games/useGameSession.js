// Solo runs the local engine. Online runs the same engine as prediction under the match host's snapshots and sends
// every api call too, so GameView never needs to know which mode it is in.
import {useEffect, useMemo} from "react";
import {useEngine} from "./useEngine.js";

// Api calls that only change this screen, so they are never sent to the host.
const LOCAL_ONLY = new Set(["setSpeed", "pause", "play", "dismissWarPopup"]);

export function useGameSession(world, client) {
    const [w, localApi, force, tick] = useEngine(world, !!client);

    // Snapshot arrivals re-render immediately instead of waiting for the 30fps tick.
    useEffect(() => {
        if (!client) return;
        client._forceRender = force;
        return () => {
            if (client._forceRender === force) client._forceRender = null;
        };
    }, [client, force]);

    // Re-apply unconfirmed commands to each snapshot through the raw engine (no re-send), so an action
    // doesn't flicker back until the host confirms it.
    useEffect(() => {
        if (!client) return;
        client._reapply = () => {
            for (const c of client._pending) {
                const fn = localApi[c.name];
                if (fn)
                    try {
                        fn(...c.args);
                    } catch {
                        /* prediction only — the host is authoritative */
                    }
            }
        };
        return () => {
            if (client._reapply) client._reapply = null;
        };
    }, [client, localApi]);

    const api = useMemo(() => {
        if (!client) return localApi;
        const net = {};
        for (const [name, fn] of Object.entries(localApi)) {
            if (LOCAL_ONLY.has(name)) {
                net[name] = () => ({error: "The war waits for no one."});
                continue;
            }
            net[name] = (...args) => {
                const r = fn(...args); // optimistic — next snapshot reconciles
                client.send(name, args);
                return r;
            };
        }
        return net;
    }, [client, localApi]);

    return [w, api, tick];
}
