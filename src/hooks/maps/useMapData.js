// Everything the match map draws from the world: nation tints, live layers and plan previews.
import {useMemo} from "react";
import {planPreview} from "../../models/worlds/World.js";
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
    // Colors taken provinces. Fully taken countries go into the base tint so they match the
    // conqueror's own land.
    const ownership = useOwnershipLayer(w);
    const {countryByGid} = useMapVisualEffects({mapRef, layers, mapReady, labels});

    // Strike lines for the open plan, from the same math as the real orders so they match.
    // Built only while the planning panel is open, and refreshed each tick via w.time.
    const battlePreview = useMemo(
        () => (panel === "battle" && bp.active ? planPreview(w, bp.active, mySlot) : undefined),
        [panel, bp.active, w, w.time, mySlot], // eslint-disable-line react-hooks/exhaustive-deps
    );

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
