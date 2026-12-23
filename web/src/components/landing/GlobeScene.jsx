// A scripted loop on the game's own map and missile drawing (through `@game`), painted at dusk.
import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {Layer, Marker, Source} from "react-map-gl/maplibre";
import WorldMap from "@game/components/maps/WorldMap.jsx";
import SkyLayer from "@game/components/maps/SkyLayer.jsx";
import Explosion from "@game/components/maps/Explosion.jsx";
import UnitIcon from "@game/components/icons/UnitIcon.jsx";
import {UNIT_ICON} from "@game/constants/units/UnitConstants.js";
import {radarRangeOf, UNITS} from "@game/models/worlds/World.js";
import {geoCircle} from "@game/utils/geo/GeodesicUtility.js";
import {GLOBE_LOOK, globePaint} from "../../constants/landing/GlobeLookConstants.js";
import {
    burstLight,
    burstsOf,
    cityLights,
    sinceOn,
    skyAt,
    zoomForRadius,
} from "../../utils/landing/GlobeSceneUtility.js";

const STATE_HZ = 30;
const EXPLOSION_SEC = 0.82;

// The camera sways a few degrees, so the globe never sits dead still.
const SWAY_LNG = 3;
const SWAY_PERIOD_SEC = 80;

const OWN_SLOT = 0;

function useCities() {
    const [cities, setCities] = useState(null);
    useEffect(() => {
        const controller = new AbortController();
        fetch("/data/cities.json", {signal: controller.signal})
            .then((r) => r.json())
            .then(setCities)
            // The globe draws without its lights when the file cannot be read.
            .catch(() => {});
        return () => controller.abort();
    }, []);
    return cities;
}

const glowAt = (radius) => ["interpolate", ["linear"], ["get", "power"], 0, 3, 1, radius];

// Range rings from the game's own unit figures. Units without a range get none.
function ringsOf(sites) {
    const features = [];
    for (const {type, at} of sites) {
        const unit = UNITS[type];
        const battery = unit?.kind === "defense";
        const km = battery ? unit.range : radarRangeOf(type);
        if (!(km > 0)) continue;
        const ring = geoCircle(at[0], at[1], km, 96, 0);
        features.push({...ring, properties: {battery: battery ? 1 : 0}});
    }
    return {type: "FeatureCollection", features};
}

export default function GlobeScene({shot, onReady}) {
    const [map, setMap] = useState(null);
    const [clock, setClock] = useState(shot.startAt);
    const [globe, setGlobe] = useState(null);
    const cities = useCities();
    const readyRef = useRef(false);

    const lights = useMemo(() => cityLights(cities), [cities]);
    const rings = useMemo(() => ringsOf(shot.sites), [shot]);
    const bursts = useMemo(() => burstsOf(shot.missiles), [shot]);
    const sky = useMemo(() => skyAt(shot.missiles, clock, shot.loop), [shot, clock]);
    const light = useMemo(() => burstLight(bursts, clock, shot.loop), [shot, bursts, clock]);

    // Kept stable, because the map calls it from its own load event.
    const onMap = useCallback(
        (m) => {
            const paint = () => {
                for (const [layer, property, value] of globePaint(shot.standing)) {
                    try {
                        if (m.getLayer(layer)) m.setPaintProperty(layer, property, value);
                    } catch {
                        /* The style is still loading; `styledata` runs this again. */
                    }
                }
            };
            paint();
            m.on("styledata", paint);
            setMap(m);
        },
        [shot],
    );

    // Puts the globe where the shot wants it and moves it with the page's size and the sway.
    const aim = useCallback(
        (m, seconds) => {
            const box = m.getContainer();
            const width = box.clientWidth;
            const height = box.clientHeight;
            if (!width || !height) return null;
            const {x, y, radius} = shot.frame(width, height);
            const sway = SWAY_LNG * Math.sin((seconds * 2 * Math.PI) / SWAY_PERIOD_SEC);
            m.jumpTo({
                center: [shot.camera.lng + sway, shot.camera.lat],
                zoom: shot.camera.zoom ?? zoomForRadius(radius, height, shot.camera.lat),
                padding: {
                    left: Math.max(0, (2 * x - 1) * width),
                    right: Math.max(0, (1 - 2 * x) * width),
                    top: Math.max(0, (2 * y - 1) * height),
                    bottom: Math.max(0, (1 - 2 * y) * height),
                },
            });
            return {x: x * width, y: y * height, radius};
        },
        [shot],
    );

    useEffect(() => {
        if (!map) return;
        let frame = 0;
        let last = 0;
        let elapsed = 0;
        const place = () => {
            try {
                map.resize();
                setGlobe(aim(map, elapsed));
            } catch {
                /* The map is being removed. */
            }
        };
        place();
        const observer = new ResizeObserver(place);
        observer.observe(map.getContainer());

        const step = (now) => {
            frame = requestAnimationFrame(step);
            const since = last ? (now - last) / 1000 : 0;
            if (last && since < 1 / STATE_HZ - 0.004) return;
            last = now;
            const box = map.getContainer().getBoundingClientRect();
            // Stands down off screen, so scrolling the rest of the page costs nothing.
            if (document.hidden || box.bottom <= 0 || box.top >= window.innerHeight) return;
            if (!readyRef.current) {
                if (map.areTilesLoaded()) {
                    readyRef.current = true;
                    onReady?.(map);
                }
                return;
            }
            if (shot.frozen) return;
            elapsed += Math.min(since, 0.1);
            setClock((shot.startAt + elapsed) % shot.loop);
            aim(map, elapsed);
        };
        frame = requestAnimationFrame(step);
        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
        };
    }, [map, aim, shot, onReady]);

    const L = GLOBE_LOOK;
    const hostile = sky.projectiles.filter((p) => p.slot !== OWN_SLOT);
    const own = sky.projectiles.filter((p) => p.slot === OWN_SLOT);

    return (
        <div aria-hidden inert className="pointer-events-none absolute inset-0 overflow-hidden">
            {globe && <span className="db-globe-rim" style={globeBox(globe)} />}
            <WorldMap minZoom={0} onMap={onMap} interactiveLayerIds={[]}>
                <Source id="landing-rings" type="geojson" data={rings}>
                    <Layer
                        id="landing-ring-fill"
                        type="fill"
                        paint={{
                            "fill-color": L.sensor,
                            "fill-opacity": ["case", ["==", ["get", "battery"], 1], 0.07, 0.03],
                        }}
                    />
                    <Layer
                        id="landing-ring-line"
                        type="line"
                        paint={{"line-color": L.sensor, "line-width": 1, "line-opacity": 0.5}}
                    />
                </Source>
                <Source id="landing-lights" type="geojson" data={lights}>
                    <Layer
                        id="landing-light-glow"
                        type="circle"
                        filter={["==", ["get", "suburb"], 0]}
                        paint={{
                            "circle-color": L.cityGlow,
                            "circle-blur": 1,
                            "circle-radius": ["interpolate", ["linear"], ["zoom"], 2.4, glowAt(24), 4.2, glowAt(46)],
                            "circle-opacity": ["interpolate", ["linear"], ["get", "power"], 0, 0.08, 1, 0.5],
                        }}
                    />
                    <Layer
                        id="landing-light-core"
                        type="circle"
                        paint={{
                            "circle-color": L.cityCore,
                            "circle-blur": 0.3,
                            "circle-radius": [
                                "case",
                                ["==", ["get", "suburb"], 1],
                                1,
                                ["interpolate", ["linear"], ["get", "power"], 0, 0.8, 1, 3],
                            ],
                            "circle-opacity": [
                                "case",
                                ["==", ["get", "suburb"], 1],
                                ["get", "power"],
                                ["interpolate", ["linear"], ["get", "power"], 0, 0.5, 0.6, 1],
                            ],
                        }}
                    />
                </Source>
                <Source id="landing-bursts" type="geojson" data={light}>
                    <Layer
                        id="landing-burst-ground"
                        type="circle"
                        paint={{
                            "circle-color": ["case", ["==", ["get", "hit"], 1], L.burst, L.sensor],
                            "circle-blur": 1,
                            "circle-radius": [
                                "*",
                                ["case", ["==", ["get", "hit"], 1], 90, 60],
                                ["sqrt", ["get", "glow"]],
                            ],
                            "circle-opacity": ["*", 0.75, ["get", "glow"]],
                        }}
                    />
                </Source>
                {shot.sites.map((s) => (
                    <Marker key={`${s.type}${s.at}`} longitude={s.at[0]} latitude={s.at[1]} opacityWhenCovered="0">
                        <UnitIcon name={UNIT_ICON[s.type]} color="var(--text)" size={shot.iconSize ?? 15} />
                    </Marker>
                ))}
                {bursts
                    .filter((b) => sinceOn(shot.loop, clock, b.time) < EXPLOSION_SEC)
                    .map((b) => (
                        <Marker key={b.id} longitude={b.lng} latitude={b.lat} opacityWhenCovered="0">
                            <div style={{transform: `scale(${shot.burstScale ?? 1.6})`}}>
                                <Explosion kind={b.kind} />
                            </div>
                        </Marker>
                    ))}
            </WorldMap>
            {globe && <span className="db-globe-shade" style={globeBox(globe)} />}
            <div className="db-sky-hostile absolute inset-0">
                <SkyLayer map={map} projectiles={hostile} interceptors={[]} mySlot={OWN_SLOT} />
            </div>
            <div className="db-sky-own absolute inset-0">
                <SkyLayer map={map} projectiles={own} interceptors={sky.interceptors} mySlot={OWN_SLOT} />
            </div>
        </div>
    );
}

function globeBox({x, y, radius}) {
    return {left: x - radius, top: y - radius, width: radius * 2, height: radius * 2};
}
