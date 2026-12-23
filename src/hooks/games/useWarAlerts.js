// Shows a notice when a nation declares war on the player or an ally pulls them in. It reads the shared
// event stream, not warPopups, because online the match host can't send a popup to one seat.
import {useEffect, useRef, useState} from "react";

export function useWarAlerts({w, mySlot}) {
    const seen = useRef(null);
    if (!seen.current) seen.current = new Set(w.events.map((e) => e.id));
    const [alerts, setAlerts] = useState([]);

    useEffect(() => {
        const fresh = [];
        for (const e of w.events) {
            if (seen.current.has(e.id)) continue;
            seen.current.add(e.id);
            // War declared on the player: the attacker is the foe.
            if (e.type === "war" && e.b === mySlot) fresh.push({id: e.id, kind: "war-declared", foe: e.a});
            // Pulled into a war by a defensive pact — the aggressor (e.b) is the foe.
            else if (e.type === "callToArms" && e.a === mySlot)
                fresh.push({id: e.id, kind: "called-to-arms", foe: e.b});
        }
        // Cap the seen set like useEventEffects does; everything current is already drained.
        if (seen.current.size > 500) seen.current = new Set(w.events.map((e) => e.id));
        if (fresh.length) setAlerts((q) => [...q, ...fresh]);
    }, [w.time]); // eslint-disable-line react-hooks/exhaustive-deps

    const dismiss = (id) => setAlerts((q) => q.filter((a) => a.id !== id));
    return {alerts, dismiss};
}
