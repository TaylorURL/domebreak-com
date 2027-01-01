// Who is online and what they're doing, keyed by user id, plus a last_seen heartbeat. Returns
// {count, byId}; count is null until the first sync.
import {useEffect, useRef, useState} from "react";
import {supabase} from "../../services/supabase/SupabaseService.js";
import {heartbeat} from "../../services/accounts/AccountService.js";
import {currentUserId} from "../../services/supabase/DatabaseService.js";

const HEARTBEAT_MS = 90_000;

export function usePresence(enabled, activity, party) {
    const [state, setState] = useState({count: null, byId: {}});
    const chRef = useRef(null);
    const payloadRef = useRef({activity, party: party ?? null});

    useEffect(() => {
        if (!enabled) {
            setState({count: null, byId: {}});
            return;
        }
        let cancelled = false,
            ch = null,
            hb = null;
        currentUserId().then((uid) => {
            if (cancelled) return;
            ch = supabase.channel("db-online", {config: {presence: {key: uid || undefined}}});
            chRef.current = ch;
            const sync = () => {
                if (chRef.current !== ch) return;
                const st = ch.presenceState();
                const byId = {};
                for (const [key, metas] of Object.entries(st)) byId[key] = metas[metas.length - 1] || {};
                setState({count: Object.keys(st).length, byId});
            };
            ch.on("presence", {event: "sync"}, sync)
                .on("presence", {event: "join"}, sync)
                .on("presence", {event: "leave"}, sync)
                .subscribe((status) => {
                    if (status !== "SUBSCRIBED") return;
                    ch.track({at: Date.now(), ...payloadRef.current});
                    heartbeat();
                    // The channel reports SUBSCRIBED again after every reconnect.
                    clearInterval(hb);
                    hb = setInterval(heartbeat, HEARTBEAT_MS);
                });
        });
        return () => {
            cancelled = true;
            chRef.current = null;
            if (hb) clearInterval(hb);
            if (ch) supabase.removeChannel(ch);
        };
    }, [enabled]);

    // Broadcast again whenever the player's activity or party changes.
    const key = `${activity}|${party ? `${party.id}:${party.seats}/${party.max}:${party.join_mode}` : ""}`;
    useEffect(() => {
        payloadRef.current = {activity, party: party ?? null};
        if (chRef.current) chRef.current.track({at: Date.now(), ...payloadRef.current});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    return state;
}
