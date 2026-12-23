// Map effects that follow layer toggles and zoom: country layer visibility, unit fade and country
// names for hover. `tint` is the whose-land-is-it color from useOwnershipLayer.
import {useEffect, useMemo} from "react";
import {COUNTRY_FILL_OPACITY, COUNTRY_TINT_OPACITY} from "../../constants/maps/MapPaintConstants.js";
import {toGid3} from "../../constants/countries/ISO3Constants.js";
import {norm01} from "../../utils/math/MathUtility.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

// Units fade out as the camera zooms out: fully shown at UNIT_FADE_ZOOM[1], gone by UNIT_FADE_ZOOM[0].
const UNIT_FADE_ZOOM = [1.2, 2.1];

export function useMapVisualEffects({mapRef, layers, mapReady, labels, tint}) {
    // Countries layer visibility (keep fill queryable at opacity 0 so land/water tests still work).
    useEffect(() => {
        safeMap(mapRef.current, (m) => {
            m.setPaintProperty("country-fill", "fill-opacity", layers.countries ? COUNTRY_FILL_OPACITY : 0);
            m.setLayoutProperty("country-line", "visibility", layers.countries ? "visible" : "none");
        });
    }, [layers.countries, mapReady, mapRef]);

    // Set here and not through a <Layer>: that one counts a color as drawn even when the map wasn't ready for it,
    // so a war that loaded faster than its map kept every country grey.
    useEffect(() => {
        safeMap(mapRef.current, (m) => {
            m.setPaintProperty("country-tint", "fill-color", tint);
            m.setPaintProperty("country-tint", "fill-opacity", layers.countries ? COUNTRY_TINT_OPACITY : 0);
        });
    }, [tint, layers.countries, mapReady, mapRef]);

    // The fade is a CSS variable on the map container, not React state, so zooming doesn't re-render
    // every marker.
    useEffect(() => {
        const m = mapRef.current;
        if (!m) return;
        const container = m.getContainer();
        const [lo, hi] = UNIT_FADE_ZOOM;
        const apply = () => {
            const o = norm01(m.getZoom(), lo, hi);
            container.style.setProperty("--db-unit-opacity", o.toFixed(3));
            container.classList.toggle("db-units-faded", o < 0.04);
        };
        apply();
        m.on("zoom", apply);
        return () => {
            m.off("zoom", apply);
            container.style.removeProperty("--db-unit-opacity");
            container.classList.remove("db-units-faded");
        };
    }, [mapReady, mapRef]);

    // GID_0 (ISO3) → country label, for the zoomed-out country hover readout.
    const countryByGid = useMemo(() => {
        const o = {};
        for (const l of labels || []) {
            const g = toGid3(l.iso);
            if (g) o[g] = l;
        }
        return o;
    }, [labels]);

    return {countryByGid};
}
