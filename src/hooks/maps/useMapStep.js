// The map's zoom and center latitude in coarse steps, for work that depends on the view but need not follow
// every frame of it.
import {useEffect, useState} from "react";
import {useMap} from "react-map-gl/maplibre";

const ZOOM_STEP = 0.25;
const LAT_STEP = 6;

const read = (map) => ({
    zoom: Math.round(map.getZoom() / ZOOM_STEP) * ZOOM_STEP,
    lat: Math.round(map.getCenter().lat / LAT_STEP) * LAT_STEP,
});

export function useMapStep() {
    const map = useMap().current?.getMap();
    const [step, setStep] = useState(() => (map ? read(map) : {zoom: 2, lat: 0}));
    useEffect(() => {
        if (!map) return;
        const follow = () => {
            const next = read(map);
            setStep((cur) => (cur.zoom === next.zoom && cur.lat === next.lat ? cur : next));
        };
        follow();
        map.on("move", follow);
        return () => map.off("move", follow);
    }, [map]);
    return step;
}
