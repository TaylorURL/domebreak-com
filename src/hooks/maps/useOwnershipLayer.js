// Country colors by the player's standing (GID_0), plus a province layer (GID_1) that recolors land
// captured in war. Province lookup comes from public/assets/city-region.json.
import {useEffect, useRef, useState} from "react";
import {loadJsonAsset} from "../../services/assets/JSONAssetService.js";
import {useCancellableEffect} from "../lifecycle/useCancellableEffect.js";
import {toGid3} from "../../constants/countries/ISO3Constants.js";
import {
    buildNationEdge,
    buildPoliticalTint,
    conquestOverlay,
    NEUTRAL_TINT,
    standingInk,
} from "../../utils/maps/PoliticalTintUtility.js";

const EMPTY = "rgba(0,0,0,0)";
// Stable identity for "no country fully conquered" — the base tint keys its
// rebuild on this map's identity, so an empty match hands back the same object.
const EMPTY_CONQUERED = new Map();
const EMPTY_EDGE = {color: EMPTY, order: 0, ids: []};

export function useOwnershipLayer(w) {
    const cityRegionRef = useRef(null); // cityId -> GID_1 (province)
    const sigRef = useRef(null);
    const [fill, setFill] = useState(EMPTY);
    const [ids, setIds] = useState([]);
    // Countries one power has fully taken, colored like the conqueror. This also covers provinces with
    // no city, which the province layer can't reach.
    const [conquered, setConquered] = useState(EMPTY_CONQUERED);
    // The base country fill, as a GID_0 match expression MapLayers paints the
    // country-tint layer with.
    const [tint, setTint] = useState(NEUTRAL_TINT);
    // The bright borders of the nations in the war, drawn over the plain ones.
    const [edge, setEdge] = useState(EMPTY_EDGE);

    // Static lookup, loaded once. Bump sigRef so the next tick rebuilds once ready.
    useCancellableEffect((t) => {
        loadJsonAsset("/assets/city-region.json", {cache: true}).then((j) => {
            if (t.cancelled || !j) return;
            cityRegionRef.current = j;
            sigRef.current = null;
        });
    }, []);

    useEffect(() => {
        const me = w.nations.find((n) => n.slot === w.mySlot);
        // Checksum of city owners and nation states, so the slow rebuild runs only when one changes. Nation
        // state is included because a knocked-out nation changes no city's owner.
        let sig = w.mySlot | 0;
        for (const c of w.cities) sig = (Math.imul(sig, 31) + c.slot * 2 + (c.alive ? 1 : 0)) | 0;
        for (const n of w.nations) {
            const rel = me?.relations?.[n.slot] === "war" ? 2 : me?.relations?.[n.slot] === "ally" ? 1 : 0;
            sig =
                (Math.imul(sig, 31) + (n.alive ? 8 : 0) + (n.active === false ? 4 : 0) + (n.wipedOut ? 16 : 0) + rel) |
                0;
        }
        if (sig === sigRef.current) return;
        sigRef.current = sig;

        // A captured province takes the color of whoever holds it now.
        const inks = {};
        for (const n of w.nations) {
            const gid = toGid3(n.iso);
            if (gid) inks[gid] = standingInk(n, w.mySlot, me);
        }

        const cityRegion = cityRegionRef.current;
        const {
            pairs,
            lineIds,
            conquered: conq,
        } = cityRegion
            ? conquestOverlay({cities: w.cities, nations: w.nations, cityRegion, flags: inks})
            : {pairs: [], lineIds: [], conquered: EMPTY_CONQUERED};

        setFill(pairs.length ? ["match", ["get", "GID_1"], ...pairs, EMPTY] : EMPTY);
        setIds(lineIds);
        // Keep the old object when nothing changed, so the country colors don't rebuild.
        setConquered((prev) => (sameConquered(prev, conq) ? prev : conq));
        setTint(buildPoliticalTint({nations: w.nations, mySlot: w.mySlot, conquered: conq}).tint);
        setEdge(buildNationEdge({nations: w.nations, mySlot: w.mySlot, conquered: conq}));
    }, [w, w.time]);

    return {fill, ids, conquered, tint, edge};
}

// True when two native-GID_0 -> conqueror-GID_0 maps hold the same entries.
function sameConquered(a, b) {
    if (a === b) return true;
    if (a.size !== b.size) return false;
    for (const [k, v] of a) if (b.get(k) !== v) return false;
    return true;
}
