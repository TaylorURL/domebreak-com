// Where crowded unit tokens go. It works them out again only when a unit moves far enough to see, joins, leaves or is
// selected, or the map passes a quarter zoom step.
import {useEffect, useMemo, useState} from "react";
import {foldNum, foldStr} from "../../utils/math/ChecksumUtility.js";
import {crowdUnits} from "../../utils/maps/UnitCrowdUtility.js";
import {unitScaleAt} from "../../utils/maps/MapScaleUtility.js";

const TOKEN_PX = 36;
const STEPS = 4;
const RAD = Math.PI / 180;

export function useUnitCrowds({map, units, held, cities}) {
    const [view, setView] = useState({step: 0, lat: 0});
    useEffect(() => {
        if (!map) return undefined;
        const read = () => {
            const step = Math.round(map.getZoom() * STEPS);
            const lat = Math.round(map.getCenter().lat / 8) * 8;
            setView((v) => (v.step === step && v.lat === lat ? v : {step, lat}));
        };
        read();
        map.on("move", read);
        return () => map.off("move", read);
    }, [map]);

    const zoom = view.step / STEPS;
    const grain = 2 ** Math.max(0, zoom - 1);
    let sig = 0;
    for (const u of units) {
        sig = foldStr(sig, u.id);
        sig = foldNum(sig, Math.round(u.lng * grain));
        sig = foldNum(sig, Math.round(u.lat * grain));
    }
    return useMemo(() => {
        const world = (512 * 2 ** zoom) / 360;
        const globe = map?.getProjection?.()?.type === "globe";
        const pxPerDeg = (lat) => world / Math.cos((globe ? view.lat : lat) * RAD);
        return crowdUnits(units, {zoom, size: TOKEN_PX * unitScaleAt(zoom), pxPerDeg, held, cities});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sig, view, held, map]);
}
