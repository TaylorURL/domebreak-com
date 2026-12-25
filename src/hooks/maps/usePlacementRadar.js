import {useEffect, useRef} from "react";
import {radarRangeOf} from "../../models/worlds/World.js";

export function usePlacementRadar({w, placing, moving, layers, setLayers}) {
    // Turns the radar layer on while a radar unit is placed or moved, then sets it back.
    // The old value is saved only when placement starts, so a toggle midway can't undo it.
    const savedRadarRef = useRef(null);
    useEffect(() => {
        const type = placing || (moving && w.units.find((u) => u.id === moving)?.type);
        const emits = !!type && radarRangeOf(type) > 0;
        if (emits && savedRadarRef.current === null) {
            savedRadarRef.current = layers.radar;
            if (!layers.radar) setLayers((L) => ({...L, radar: true}));
        } else if (!emits && savedRadarRef.current !== null) {
            const prev = savedRadarRef.current;
            savedRadarRef.current = null;
            setLayers((L) => (L.radar === prev ? L : {...L, radar: prev}));
        }
        // w.units is left out of the deps so this doesn't run on every sim tick.
    }, [placing, moving]); // eslint-disable-line react-hooks/exhaustive-deps
}
