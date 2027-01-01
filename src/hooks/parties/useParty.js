// The signed-in player's party (null when not in one), kept live. Actions return the new state or
// {error}, and joining or leaving looks the party up again.
import {useCallback, useEffect, useRef, useState} from "react";
import {
    createParty,
    fetchMyPartyId,
    getParty,
    inviteToParty,
    joinParty,
    kickFromParty,
    launchPartyPrivate,
    leaveParty,
    queuePartyPublic,
    setPartyIso,
    setPartyJoinMode,
    setPartyReady,
    watchParty,
} from "../../services/parties/PartyService.js";
import {currentUserId} from "../../services/supabase/DatabaseService.js";
import {useCancellableEffect} from "../lifecycle/useCancellableEffect.js";

const LOOKUP_RETRY_MS = 5000;

export function useParty(enabled) {
    const [state, setState] = useState({party: null, members: []});
    const [meId, setMeId] = useState(null);
    const pidRef = useRef(null);
    const unwatchRef = useRef(null);

    useEffect(() => {
        if (!enabled) {
            setMeId(null);
            return;
        }
        currentUserId().then((uid) => setMeId(uid));
    }, [enabled]);

    const stopWatch = () => {
        if (unwatchRef.current) unwatchRef.current();
        unwatchRef.current = null;
    };

    const refresh = useCallback(async () => {
        const pid = pidRef.current;
        if (!pid) {
            setState({party: null, members: []});
            return;
        }
        const res = await getParty(pid);
        // The player may have left or changed party while this was loading.
        if (pidRef.current !== pid) return;
        // A lost reply is not a refusal, so the party stays until the server answers.
        if (res?.error && !res.refused) return;
        if (res?.party) setState({party: res.party, members: res.members || []});
        else {
            pidRef.current = null;
            stopWatch();
            setState({party: null, members: []});
        }
    }, []);

    // Point the hook at a party id: (re)watch it and pull fresh state.
    const bind = useCallback(
        (pid) => {
            if (pidRef.current === pid && unwatchRef.current) return refresh();
            stopWatch();
            pidRef.current = pid || null;
            if (pid) unwatchRef.current = watchParty(pid, refresh);
            return refresh();
        },
        [refresh],
    );

    // Look up the player's party when enabled or when sign-in changes.
    useCancellableEffect(
        (t) => {
            if (!enabled) {
                stopWatch();
                pidRef.current = null;
                setState({party: null, members: []});
                return;
            }
            let retry = null;
            const lookUp = async () => {
                const pid = await fetchMyPartyId();
                // A party created or joined during the lookup is newer than its answer.
                if (t.cancelled || pidRef.current) return;
                if (pid === undefined) retry = setTimeout(lookUp, LOOKUP_RETRY_MS);
                else bind(pid);
            };
            lookUp();
            return () => {
                clearTimeout(retry);
                stopWatch();
            };
        },
        [enabled, bind],
    );

    // Actions. Membership-changing ones re-bind; in-party tweaks just refresh.
    const rebindTo = async (res, pid) => {
        if (res?.error) return res;
        await bind(pid);
        return res;
    };
    const actions = {
        create: async (opts) => {
            const res = await createParty(opts);
            return rebindTo(res, res?.party?.id ?? (await fetchMyPartyId()));
        },
        join: async (partyId) => rebindTo(await joinParty(partyId), partyId),
        leave: async () => {
            const res = await leaveParty();
            await bind(null);
            return res;
        },
        invite: (toUser) => inviteToParty(toUser),
        setIso: async (iso) => (await setPartyIso(iso), refresh()),
        setReady: async (ready) => (await setPartyReady(ready), refresh()),
        setJoinMode: async (mode) => (await setPartyJoinMode(mode), refresh()),
        kick: async (userId) => (await kickFromParty(userId), refresh()),
        launchPrivate: () => launchPartyPrivate(),
        queuePublic: () => queuePartyPublic(),
        refresh,
    };

    return {party: state.party, members: state.members, meId, ...actions};
}
