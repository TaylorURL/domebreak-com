// Puts the dome layer on the map while the Defense Range layer is on and hands it the domes to draw.
import {useEffect, useRef} from "react";
import {useMap} from "react-map-gl/maplibre";
import {createDomeLayer} from "../../../../services/maps/DomeLayerService.js";
import {safeMap} from "../../../../utils/maps/SafeMapUtility.js";

const LAYER_ID = "defense-domes";

export default function DomeLayer({domes}) {
    const {current} = useMap();
    const map = current?.getMap?.();
    const layerRef = useRef(null);

    useEffect(() => {
        if (!map) return undefined;
        const layer = createDomeLayer(LAYER_ID);
        layerRef.current = layer;
        safeMap(map, (m) => m.addLayer(layer, m.getLayer("live-city-ruin") ? "live-city-ruin" : undefined));
        return () => {
            layerRef.current = null;
            safeMap(map, (m) => m.getLayer(LAYER_ID) && m.removeLayer(LAYER_ID));
        };
    }, [map]);

    useEffect(() => {
        layerRef.current?.setDomes(domes);
    }, [domes, map]);

    return null;
}
