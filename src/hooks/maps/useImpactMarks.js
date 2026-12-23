// The rings that impacts leave on the map, as GeoJSON. A mark ages by game time, so a paused war keeps its
// marks; the list is rebuilt twice a second at most, and not at all when there are none.
import {useMemo, useRef} from "react";
import {IMPACT_MARK_SEC} from "../../constants/maps/BlastConstants.js";
import {sideOfSlot} from "../../utils/strikes/StrikeUtility.js";
import {SOLID} from "../../utils/maps/PoliticalTintUtility.js";

const EMPTY_FC = {type: "FeatureCollection", features: []};
const STEP_SEC = 0.5;
const MAX_MARKS = 160;
const COLOR = {own: SOLID.mine, ally: SOLID.ally, hostile: SOLID.war};

export function useImpactMarks({w, mySlot}) {
    const marks = useRef([]);
    const seen = useRef(new Set());
    const step = Math.floor(w.time / STEP_SEC);
    return useMemo(() => {
        const relations = w.nations.find((n) => n.slot === mySlot)?.relations;
        for (const e of w.events) {
            if ((e.type !== "hit" && e.type !== "destroy") || e.muni || seen.current.has(e.id)) continue;
            seen.current.add(e.id);
            marks.current.push({at: e.t, lng: e.lng, lat: e.lat, side: sideOfSlot(e.slot, mySlot, relations)});
        }
        if (seen.current.size > 500) seen.current = new Set(w.events.map((e) => e.id));
        marks.current = marks.current.filter((m) => w.time - m.at < IMPACT_MARK_SEC).slice(-MAX_MARKS);
        if (!marks.current.length) return EMPTY_FC;
        return {
            type: "FeatureCollection",
            features: marks.current.map((m) => ({
                type: "Feature",
                properties: {age: Math.max(0, (w.time - m.at) / IMPACT_MARK_SEC), color: COLOR[m.side]},
                geometry: {type: "Point", coordinates: [m.lng, m.lat]},
            })),
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [w, step, mySlot]);
}
