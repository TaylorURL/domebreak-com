// Everything the match map draws from the world: nation tints, live layers and plan previews.
import {useMemo} from "react";
import {planPreview} from "../../models/worlds/World.js";
import {toGid3} from "../../constants/countries/ISO3Constants.js";
import {useDiplomacyLayer} from "./useDiplomacyLayer.js";
import {useLiveLayers} from "./useLiveLayers.js";
import {useMapVisualEffects} from "./useMapVisualEffects.js";
import {useOwnershipLayer} from "./useOwnershipLayer.js";

export function useMapData({
    w,
    mySlot,
    mapRef,
    globe,
    layers,
    mapReady,
    labels,
    backdrop,
    panel,
    bp,
    selUnit,
    teamColor,
}) {
    // Active and knocked-out nations for the map tint in useMapVisualEffects. These change
    // during play, so they are rebuilt when a nation's state flips.
    const nationSig = w.nations.reduce((s, n) => `${s}${n.active === false ? 0 : 1}${n.wipedOut ? 1 : 0}`, "");
    const {activeGids, wipedGids} = useMemo(() => {
        const active = new Set(),
            wiped = new Set();
        for (const n of w.nations) {
            const gid = toGid3(n.iso);
            if (!gid) continue;
            if (n.wipedOut) wiped.add(gid);
            else if (n.active !== false) active.add(gid);
        }
        return {activeGids: active, wipedGids: wiped};
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nationSig]);
    // Colors taken provinces. Fully taken countries go into the base tint so they match the
    // conqueror's own land.
    const ownership = useOwnershipLayer(w);
    const {countryByGid} = useMapVisualEffects({
        mapRef,
        layers,
        mapReady,
        labels,
        activeGids,
        wipedGids,
        conquered: ownership.conquered,
    });

    // Strike lines for the open plan, from the same math as the real orders so they match.
    // Built only while the planning panel is open, and refreshed each tick via w.time.
    const battlePreview = useMemo(
        () => (panel === "battle" && bp.active ? planPreview(w, bp.active, mySlot) : undefined),
        [panel, bp.active, w, w.time, mySlot], // eslint-disable-line react-hooks/exhaustive-deps
    );

    // Memoized map layer data; see useLiveLayers.
    const {
        backdropFC,
        liveFC,
        falloutFC,
        captureFC,
        mySensors,
        visUnits,
        radarFC,
        radarEmitters,
        defenseFC,
        popFC,
        ranges,
        cmdLines,
        sailLines,
        planArcsFC,
        planTargetsFC,
        planAttackersFC,
    } = useLiveLayers({
        w,
        mySlot,
        backdrop,
        layers,
        selUnit,
        teamColor,
        globe,
        battlePreview,
    });
    // Diplomacy map filter: recolor every nation by your standing (see useDiplomacyLayer).
    const diplomacy = useDiplomacyLayer(w, mySlot);

    return {
        ownership,
        countryByGid,
        diplomacy,
        backdropFC,
        liveFC,
        falloutFC,
        captureFC,
        mySensors,
        visUnits,
        radarFC,
        radarEmitters,
        defenseFC,
        popFC,
        ranges,
        cmdLines,
        sailLines,
        planArcsFC,
        planTargetsFC,
        planAttackersFC,
    };
}
