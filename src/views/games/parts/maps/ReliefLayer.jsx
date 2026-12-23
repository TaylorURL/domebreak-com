// Puts the stepped terrain on the map, under the sea and the land colors.
import {useEffect} from "react";
import {useMap} from "react-map-gl/maplibre";
import {createReliefLayer} from "../../../../services/maps/ReliefLayerService.js";
import {safeMap} from "../../../../utils/maps/SafeMapUtility.js";

const LAYER_ID = "relief-steps";

export default function ReliefLayer() {
    const {current} = useMap();
    const map = current?.getMap?.();
    useEffect(() => {
        if (!map) return undefined;
        safeMap(map, (m) => m.addLayer(createReliefLayer(LAYER_ID), "ocean-depth"));
        return () => safeMap(map, (m) => m.getLayer(LAYER_ID) && m.removeLayer(LAYER_ID));
    }, [map]);
    return null;
}
