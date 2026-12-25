// The countries around a war: the cities of those not fighting, and every country's name label.
import {useMemo} from "react";
import {clamp} from "../../utils/math/MathUtility.js";

export function useWorldBackdrop({data, belligerents, world}) {
    const backdrop = useMemo(() => {
        if (!data || !belligerents.length) return [];
        const set = new Set(belligerents),
            out = [];
        for (const [iso, arr] of Object.entries(data.cities)) if (!set.has(iso)) for (const c of arr) out.push(c);
        return out;
    }, [data, belligerents]);

    const countryLabels = useMemo(() => {
        if (!data) return [];
        // Only nations at war count; including the neutrals would label every country on the map.
        const slotOf = {};
        (world?.nations || []).forEach((n) => {
            if (n.active === false) return;
            slotOf[n.iso] = n.slot;
        });
        const out = [];
        for (const [iso, arr] of Object.entries(data.cities)) {
            if (!arr?.length) continue;
            let minLa = 90,
                maxLa = -90,
                minLo = 180,
                maxLo = -180,
                sLa = 0,
                sLo = 0;
            for (const c of arr) {
                sLa += c.lat;
                sLo += c.lng;
                if (c.lat < minLa) minLa = c.lat;
                if (c.lat > maxLa) maxLa = c.lat;
                if (c.lng < minLo) minLo = c.lng;
                if (c.lng > maxLo) maxLo = c.lng;
            }
            const lat = sLa / arr.length,
                lng = sLo / arr.length,
                spanLo = maxLo - minLo;
            const ext = Math.max(spanLo * Math.cos((lat * Math.PI) / 180), maxLa - minLa);
            let w = clamp(Math.log2(1 + ext) * 0.62, 0.45, 2.4);
            if (spanLo > 200) w = Math.min(w, 0.5); // dateline-crossing centroid is unreliable
            const cn = data.countries.find((c) => c.iso === iso);
            out.push({iso, name: cn?.name || iso, lng, lat, w, mine: slotOf[iso] === 0, combat: slotOf[iso] != null});
        }
        return out;
    }, [data, world]);

    return {backdrop, countryLabels};
}
