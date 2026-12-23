// Colors each country by the player's standing with it, keyed by GID_0. It rebuilds only when a checksum
// of relations and who is alive changes.
import {useEffect, useRef, useState} from "react";
import {toGid3} from "../../constants/countries/ISO3Constants.js";
import {LIT, standingKey} from "../../utils/maps/PoliticalTintUtility.js";

const EMPTY = "rgba(0,0,0,0)";

export function useDiplomacyLayer(w, mySlot) {
    const sigRef = useRef(null);
    const [fill, setFill] = useState(EMPTY);

    useEffect(() => {
        const me = w.nations.find((n) => n.slot === mySlot);
        if (!me) return;
        // Checksum of each nation's slot, alive flag and relation to the player.
        let sig = 0;
        for (const n of w.nations) {
            const rel =
                n.slot === mySlot ? 3 : me.relations[n.slot] === "war" ? 2 : me.relations[n.slot] === "ally" ? 1 : 0;
            sig = (Math.imul(sig, 31) + n.slot * 4 + (n.alive ? 1 : 0) * 2 + rel) | 0;
        }
        if (sig === sigRef.current) return;
        sigRef.current = sig;

        const pairs = []; // gid0, color, ...
        for (const n of w.nations) {
            const gid0 = toGid3(n.iso);
            if (!gid0) continue;
            pairs.push(gid0, LIT[standingKey(n, mySlot, me)]);
        }
        setFill(pairs.length ? ["match", ["get", "GID_0"], ...pairs, LIT.neutral] : EMPTY);
    }, [w, w.time, mySlot]);

    return {fill};
}
