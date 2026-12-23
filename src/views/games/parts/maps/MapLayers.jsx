// Everything the match draws on the map over the base style. Color always means whose it is: blue the
// player's, cyan allies and sensors, red enemies.
import {TEAM_COLOR} from "../../../../constants/maps/TeamColorConstants.js";
import {useEffect} from "react";
import {Layer, Source, useMap} from "react-map-gl/maplibre";
import {CITY_DOT, CITY_HEALTH, CITY_RUIN} from "../../../../constants/maps/CityPaintConstants.js";
import DomeLayer from "./DomeLayer.jsx";
import ReliefLayer from "./ReliefLayer.jsx";
import RadarPulse from "./RadarPulse.jsx";
import {safeMap} from "../../../../utils/maps/SafeMapUtility.js";
import {COUNTRY_TINT_OPACITY} from "../../../../constants/maps/MapPaintConstants.js";

const REGIONS_URL = `pmtiles://${typeof window !== "undefined" ? window.location.origin : ""}/assets/regions.pmtiles`;
// Captured land reads as solid as the holder's own.
const REGION_OWNER_OPACITY = COUNTRY_TINT_OPACITY;
const REGION_OWNER_LINE_WIDTH = ["interpolate", ["linear"], ["zoom"], 2, 0.6, 6, 1.4];
// Literal colors, since MapLibre can't read CSS variables.
const WHITE = "#ffffff";
// Neutral cities the player could take ring in this, apart from the player's own.
const DIM = "#8f9bb0";
// The ground everything is drawn over.
const INK = "#04070c";

export default function MapLayers({
    layers,
    hoveredGid,
    ownership,
    diplomacy,
    popFC,
    backdropFC,
    radarFC,
    radarEmitters,
    defenseFC,
    domes,
    ranges,
    cmdLines,
    inboundFC,
    sailLines,
    falloutFC,
    captureFC,
    liveFC,
    mySlot,
    teamColor,
    planArcsFC,
    planTargetsFC,
    planAttackersFC,
    planColor,
    globe,
}) {
    const {current: map} = useMap();
    // Set by hand, not with a <Layer>: the fills above are placed under this one, so it can never be removed.
    useEffect(() => {
        safeMap(map?.getMap?.(), (m) => m.setPaintProperty("country-line", "line-color", ownership.line));
    }, [map, ownership.line]);

    return (
        <>
            <ReliefLayer />
            {/* Recolors WorldMap.jsx's `country-tint` layer. It hides by opacity, not by
                unmounting, so the layers placed relative to it stay. */}
            <Layer
                id="country-tint"
                type="fill"
                source="countries"
                source-layer="countries"
                beforeId="country-line"
                paint={{
                    "fill-color": ownership.tint,
                    "fill-opacity": layers.countries ? COUNTRY_TINT_OPACITY : 0,
                    "fill-antialias": false,
                }}
            />
            {/* A lift of the whole country. An outline would trace every fjord and island of it. */}
            <Layer
                id="region-hover"
                type="fill"
                source="countries"
                source-layer="countries"
                beforeId="country-line"
                filter={["==", ["get", "GID_0"], hoveredGid || "__none__"]}
                paint={{"fill-color": WHITE, "fill-opacity": 0.045, "fill-antialias": false}}
            />
            <Source id="db-regions" type="vector" url={REGIONS_URL}>
                {/* Captured land, drawn under the borders so they stay visible. */}
                {layers.countries && (
                    <Layer
                        id="region-owner"
                        type="fill"
                        source-layer="regions"
                        beforeId="country-line"
                        paint={{"fill-color": ownership.fill, "fill-opacity": REGION_OWNER_OPACITY}}
                    />
                )}
                {layers.countries && (
                    <Layer
                        id="region-owner-line"
                        type="line"
                        source-layer="regions"
                        beforeId="country-line"
                        filter={["in", ["get", "GID_1"], ["literal", ownership.ids]]}
                        paint={{"line-color": INK, "line-width": REGION_OWNER_LINE_WIDTH}}
                    />
                )}
                {/* Diplomacy filter: whole countries lit by their standing, drawn
                    under the borders. */}
                {layers.diplomacy && (
                    <Layer
                        id="region-diplomacy"
                        type="fill"
                        source-layer="regions"
                        beforeId="country-line"
                        paint={{"fill-color": diplomacy.fill, "fill-opacity": 1}}
                    />
                )}
                {layers.states && (
                    <Layer
                        id="region-all"
                        type="line"
                        source-layer="regions"
                        beforeId="country-line"
                        paint={{
                            "line-color": WHITE,
                            "line-opacity": 0.16,
                            "line-width": 0.5,
                        }}
                    />
                )}
            </Source>
            {layers.pop && (
                <Source id="pop-src" type="geojson" data={popFC}>
                    <Layer
                        id="pop-heat"
                        type="heatmap"
                        paint={{
                            "heatmap-weight": ["get", "wt"],
                            "heatmap-intensity": 1.1,
                            "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 1, 8, 6, 42],
                            "heatmap-opacity": 0.85,
                            "heatmap-color": [
                                "interpolate",
                                ["linear"],
                                ["heatmap-density"],
                                0,
                                "rgba(0,0,0,0)",
                                0.2,
                                "#1d3a86",
                                0.45,
                                "#2b64f0",
                                0.7,
                                "#9ecbff",
                                1,
                                "#ffffff",
                            ],
                        }}
                    />
                </Source>
            )}
            {layers.backdrop && (
                <Source id="backdrop-src" type="geojson" data={backdropFC}>
                    <Layer
                        id="backdrop-cities"
                        type="circle"
                        paint={{
                            "circle-radius": ["case", ["==", ["get", "cap"], 1], 2.3, 1.3],
                            "circle-color": "#8f9bb0",
                            "circle-opacity": 0.55,
                        }}
                    />
                </Source>
            )}
            {layers.radar && (
                <Source id="radar-src" type="geojson" data={radarFC}>
                    {/* Subtle covered-area tint under the ring. */}
                    <Layer id="radar-fill" type="fill" paint={{"fill-color": ["get", "color"], "fill-opacity": 0.07}} />
                    <Layer
                        id="radar-cov"
                        type="line"
                        paint={{
                            "line-color": ["get", "color"],
                            "line-opacity": 0.75,
                            "line-width": 1.6,
                            "line-dasharray": [4, 3],
                        }}
                    />
                </Source>
            )}
            {/* Expanding "ping" pulses over the coverage rings — animated sensor return. */}
            {layers.radar && <RadarPulse emitters={radarEmitters} globe={globe} />}
            {layers.defense && (
                <Source id="defall-src" type="geojson" data={defenseFC}>
                    <Layer
                        id="defall-line"
                        type="line"
                        paint={{"line-color": ["get", "color"], "line-opacity": 0.8, "line-width": 1.4}}
                    />
                </Source>
            )}
            {layers.defense && <DomeLayer domes={domes} />}
            <Source id="ranges" type="geojson" data={ranges}>
                <Layer
                    id="range-fill"
                    type="fill"
                    filter={["!=", ["get", "radar"], 1]}
                    paint={{
                        "fill-color": ["get", "color"],
                        "fill-opacity": ["case", ["==", ["get", "sel"], 1], 0.12, 0.05],
                    }}
                />
                <Layer
                    id="range-line"
                    type="line"
                    filter={["!=", ["get", "radar"], 1]}
                    paint={{
                        "line-color": ["get", "color"],
                        "line-width": ["case", ["==", ["get", "sel"], 1], 2.4, 1],
                        "line-opacity": 0.9,
                    }}
                />
                {/* Subtle covered-area tint for a selected or being-placed radar
                    (large areas, so kept fainter than the defense-ring fill). */}
                <Layer
                    id="radar-sel-fill"
                    type="fill"
                    filter={["==", ["get", "radar"], 1]}
                    paint={{
                        "fill-color": ["get", "color"],
                        "fill-opacity": 0.06,
                    }}
                />
                <Layer
                    id="radar-ring"
                    type="line"
                    filter={["==", ["get", "radar"], 1]}
                    paint={{
                        "line-color": ["get", "color"],
                        "line-width": 2,
                        "line-opacity": 0.9,
                        "line-dasharray": [4, 3],
                    }}
                />
            </Source>
            <Source id="cmd" type="geojson" data={cmdLines}>
                <Layer
                    id="cmd-line"
                    type="line"
                    paint={{
                        "line-color": teamColor(mySlot),
                        "line-width": 2,
                        "line-opacity": 0.8,
                        "line-dasharray": [2, 2],
                    }}
                />
            </Source>
            {/* Where each hostile missile is going, and a ring on what it will hit. */}
            <Source id="inbound" type="geojson" data={inboundFC}>
                <Layer
                    id="inbound-line"
                    type="line"
                    filter={["==", ["geometry-type"], "LineString"]}
                    paint={{
                        "line-color": TEAM_COLOR.war,
                        "line-width": 2,
                        "line-opacity": 0.8,
                        "line-dasharray": [2, 2],
                    }}
                />
                <Layer
                    id="inbound-target"
                    type="circle"
                    filter={["==", ["geometry-type"], "Point"]}
                    paint={{
                        "circle-radius": 13,
                        "circle-color": TEAM_COLOR.war,
                        "circle-opacity": 0.22,
                        "circle-stroke-color": TEAM_COLOR.war,
                        "circle-stroke-width": 2.5,
                    }}
                />
            </Source>
            {/* Battle plan preview, drawn over the command lines. Targets under fire are
                solid; ones out of reach are faint and dashed. */}
            {planArcsFC && (
                <Source id="plan-arc" type="geojson" data={planArcsFC}>
                    <Layer
                        id="plan-arc-line"
                        type="line"
                        paint={{
                            "line-color": planColor || WHITE,
                            "line-width": 3,
                            "line-opacity": 0.95,
                            "line-dasharray": [2, 1.2],
                        }}
                    />
                </Source>
            )}
            {planAttackersFC && (
                <Source id="plan-atk" type="geojson" data={planAttackersFC}>
                    <Layer
                        id="plan-atk-dot"
                        type="circle"
                        paint={{
                            "circle-radius": ["case", ["==", ["get", "on"], 1], 5.5, 3.5],
                            "circle-color": planColor || WHITE,
                            "circle-opacity": ["case", ["==", ["get", "on"], 1], 0.95, 0.4],
                            "circle-stroke-color": INK,
                            "circle-stroke-width": 1.5,
                        }}
                    />
                </Source>
            )}
            {planTargetsFC && (
                <Source id="plan-tgt" type="geojson" data={planTargetsFC}>
                    <Layer
                        id="plan-tgt-ring"
                        type="circle"
                        filter={["==", ["get", "hit"], 1]}
                        paint={{
                            "circle-radius": 10,
                            "circle-color": "rgba(0,0,0,0)",
                            "circle-stroke-color": planColor || WHITE,
                            "circle-stroke-width": 3,
                            "circle-stroke-opacity": 0.9,
                        }}
                    />
                    {/* Live targets the plan can't reach yet — a faint, thinner ring so the
                    player sees what's out there but not currently under fire. */}
                    <Layer
                        id="plan-tgt-idle"
                        type="circle"
                        filter={["!=", ["get", "hit"], 1]}
                        paint={{
                            "circle-radius": 7,
                            "circle-color": "rgba(0,0,0,0)",
                            "circle-stroke-color": planColor || WHITE,
                            "circle-stroke-width": 1.8,
                            "circle-stroke-opacity": 0.6,
                        }}
                    />
                </Source>
            )}
            <Source id="sail" type="geojson" data={sailLines}>
                <Layer
                    id="sail-line"
                    type="line"
                    filter={["==", ["get", "k"], "line"]}
                    paint={{
                        "line-color": teamColor(mySlot),
                        "line-width": 2,
                        "line-opacity": 0.8,
                        "line-dasharray": [1, 1.4],
                    }}
                />
                <Layer
                    id="sail-dot"
                    type="circle"
                    filter={["==", ["get", "k"], "dot"]}
                    paint={{
                        "circle-radius": 4,
                        "circle-color": WHITE,
                        "circle-stroke-color": teamColor(mySlot),
                        "circle-stroke-width": 2,
                    }}
                />
            </Source>
            {/* Fallout haze that fades with the cloud, with a dashed danger edge. Drawn
                under the cities. */}
            <Source id="fallout-src" type="geojson" data={falloutFC}>
                <Layer
                    id="fallout-haze"
                    type="fill"
                    paint={{
                        "fill-color": "#dfe6f0",
                        "fill-opacity": ["*", ["get", "intensity"], 0.26],
                    }}
                />
                <Layer
                    id="fallout-edge"
                    type="line"
                    paint={{
                        "line-color": "#dfe6f0",
                        "line-width": 3,
                        "line-dasharray": [1.5, 1],
                        "line-opacity": ["*", ["get", "intensity"], 0.9],
                    }}
                />
            </Source>
            {/* A ring that fills in as a city is captured, drawn under the city dot. */}
            <Source id="capture-src" type="geojson" data={captureFC}>
                <Layer
                    id="capture-fill"
                    type="fill"
                    paint={{
                        "fill-color": ["get", "color"],
                        "fill-opacity": ["*", ["get", "progress"], 0.45],
                    }}
                />
                <Layer
                    id="capture-ring"
                    type="line"
                    paint={{
                        "line-color": ["get", "color"],
                        "line-width": 3,
                        "line-dasharray": [2, 1],
                        "line-opacity": ["+", 0.35, ["*", ["get", "progress"], 0.55]],
                    }}
                />
            </Source>
            <Source id="live-src" type="geojson" data={liveFC}>
                {/* Destroyed city: a black crater inside a heavy red ring, larger than a live
                    city so a ruin reads unmistakably at map scale. */}
                <Layer id="live-city-ruin" type="circle" filter={["==", ["get", "dead"], 1]} paint={CITY_RUIN} />
                <Layer id="live-city-health" type="circle" filter={["<", ["get", "vit"], 0.999]} paint={CITY_HEALTH} />
                <Layer
                    id="live-cities"
                    type="circle"
                    paint={{
                        ...CITY_DOT,
                        "circle-stroke-color": ["case", ["==", ["get", "neutral"], 1], DIM, ["get", "color"]],
                    }}
                />
            </Source>
        </>
    );
}
