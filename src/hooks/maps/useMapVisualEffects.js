// Map effects that follow layer toggles and zoom: country layer visibility, unit fade and country
// names for hover. Country colors come from useOwnershipLayer.
import {useEffect, useMemo} from "react";
import {COUNTRY_FILL_OPACITY} from "../../constants/maps/MapPaintConstants.js";
import {toGid3} from "../../constants/countries/ISO3Constants.js";
import {norm01} from "../../utils/math/MathUtility.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

// Units fade out as the camera zooms out: fully shown at UNIT_FADE_ZOOM[1], gone by UNIT_FADE_ZOOM[0].
const UNIT_FADE_ZOOM = [1.8, 3.0];

export function useMapVisualEffects({mapRef, layers, mapReady, labels, tint, borderLine}) {
    // Countries layer visibility (keep fill queryable at opacity 0 so land/water tests still work).
    useEffect(() => {
        safeMap(mapRef.current, (m) => {
            m.setPaintProperty("country-fill", "fill-opacity", layers.countries ? COUNTRY_FILL_OPACITY : 0);
            m.setLayoutProperty("country-line", "visibility", layers.countries ? "visible" : "none");
        });
    }, [layers.countries, mapReady, mapRef]);

    // Set on the map itself, since a color handed to a layer before the style has loaded is dropped.
    useEffect(() => {
        if (!tint) return;
        safeMap(mapRef.current, (m) => m.setPaintProperty("country-tint", "fill-color", tint));
    }, [tint, mapReady, mapRef]);

    // Borders take the standing of the country they enclose.
    useEffect(() => {
        if (!borderLine) return;
        safeMap(mapRef.current, (m) => m.setPaintProperty("country-line", "line-color", borderLine));
    }, [borderLine, mapReady, mapRef]);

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
            // Marks shrink a little far out, where they crowd. Coarse steps keep a zoom from restyling every one.
            const near = Math.round(norm01(m.getZoom(), 3.4, 5) * 5) / 5;
            container.style.setProperty("--db-unit-scale", (0.84 + near * 0.16).toFixed(2));
        };
        apply();
        m.on("zoom", apply);
        return () => {
            m.off("zoom", apply);
            container.style.removeProperty("--db-unit-opacity");
            container.style.removeProperty("--db-unit-scale");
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
