// The room units and badges take on the map, as clear icons, so MapLibre sets city names around them. It draws
// nothing. The layer is above the names, since MapLibre gives the top layer its place first.
import {memo, useEffect, useState} from "react";
import {Layer, Source, useMap} from "react-map-gl/maplibre";

const IMAGE = "unit-room";
const IMAGE_PX = 20;
const LAYOUT = {
    "icon-image": IMAGE,
    "icon-size": ["get", "size"],
    "icon-offset": ["get", "offset"],
    "icon-allow-overlap": true,
    "icon-padding": 1,
};

const RoomLayer = memo(function RoomLayer({room}) {
    const features = [];
    for (const r of room) {
        // Icons are square, so a wide badge is a row of them.
        const n = Math.max(1, Math.round(r.w / r.h));
        const size = r.h / IMAGE_PX;
        for (let i = 0; i < n; i++)
            features.push({
                type: "Feature",
                properties: {size, offset: [(r.dx + (i - (n - 1) / 2) * r.h) / size, r.dy / size]},
                geometry: {type: "Point", coordinates: [r.lng, r.lat]},
            });
    }
    return (
        <Source id="unit-room-src" type="geojson" data={{type: "FeatureCollection", features}}>
            <Layer id="unit-room" type="symbol" layout={LAYOUT} />
        </Source>
    );
});

export default function UnitRoom({room}) {
    const map = useMap().current;
    const [ready, setReady] = useState(false);
    useEffect(() => {
        const m = map?.getMap();
        if (!m) return undefined;
        const add = () => {
            if (!m.hasImage(IMAGE))
                m.addImage(IMAGE, {width: IMAGE_PX, height: IMAGE_PX, data: new Uint8Array(IMAGE_PX * IMAGE_PX * 4)});
            setReady(true);
        };
        if (m.isStyleLoaded()) add();
        else m.once("load", add);
        return () => m.off("load", add);
    }, [map]);
    if (!ready) return null;
    return <RoomLayer room={room} />;
}
