// Map effects that follow layer toggles and zoom: country layer visibility, token size and country
// names for hover. Country colors come from useOwnershipLayer.
import {useEffect, useMemo} from "react";
import {COUNTRY_FILL_OPACITY} from "../../constants/maps/MapPaintConstants.js";
import {toGid3} from "../../constants/countries/ISO3Constants.js";
import {applyMapScale, clearMapScale} from "../../utils/maps/MapScaleUtility.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

export function useMapVisualEffects({mapRef, layers, mapReady, labels}) {
    // Countries layer visibility (keep fill queryable at opacity 0 so land/water tests still work).
    useEffect(() => {
        safeMap(mapRef.current, (m) => {
            m.setPaintProperty("country-fill", "fill-opacity", layers.countries ? COUNTRY_FILL_OPACITY : 0);
            for (const id of ["country-line", "country-border"])
                m.setLayoutProperty(id, "visibility", layers.countries ? "visible" : "none");
            m.setLayoutProperty("regions-fill", "visibility", layers.countries ? "none" : "visible");
        });
    }, [layers.countries, mapReady, mapRef]);

    // The scale is a CSS variable on the map container, not React state, so zooming doesn't re-render
    // every marker.
    useEffect(() => {
        const m = mapRef.current;
        if (!m) return;
        const container = m.getContainer();
        const apply = () => applyMapScale(container, m.getZoom());
        apply();
        m.on("zoom", apply);
        return () => {
            m.off("zoom", apply);
            clearMapScale(container);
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
