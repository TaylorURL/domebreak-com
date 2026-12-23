// Everything the war draws on the planet. The player is blue and white, allies and sensor rings pale blue,
// enemies red, and nobody else is lit.
import {Layer, Source} from "react-map-gl/maplibre";
import {COUNTRY_TINT_OPACITY} from "../../../../constants/maps/MapPaintConstants.js";
import {vitPaint} from "../../../../utils/vitality/VitalityUtility.js";
import RadarPulse from "./RadarPulse.jsx";

const REGIONS_URL = `pmtiles://${typeof window !== "undefined" ? window.location.origin : ""}/assets/regions.pmtiles`;
// Controlled-territory tint: strong enough to read the controller at the whole-earth
// view, easing off as you zoom in and the real relief takes over.
const REGION_OWNER_OPACITY = ["interpolate", ["linear"], ["zoom"], 2, 0.42, 4, 0.36, 5.5, 0.28];
const REGION_OWNER_LINE_WIDTH = ["interpolate", ["linear"], ["zoom"], 2, 0.6, 6, 1.4];
// Diplomacy filter tint: strong when zoomed out, fading as the camera zooms in.
const REGION_DIPLO_OPACITY = ["interpolate", ["linear"], ["zoom"], 2, 0.62, 4, 0.52, 6, 0.36];
// Literal colors, since MapLibre can't read CSS variables.
const WHITE = "#ffffff";
// The dim grey, same source: a bordering neutral city rings in it, so a city you
// could march on reads apart from one of your own without taking a colour.
const DIM = "#b1bccd";
// Hostile and danger.
const RED = "#e0574f";
// The ground everything is drawn over.
const INK = "#04060b";
// Hides the plain border under the lit ones' glow at world zoom and keeps it slim close in.
const EDGE_WIDTH = ["interpolate", ["linear"], ["zoom"], 2, 0.5, 4, 0.7, 6, 1, 8, 1.8];
// Kept faint far out, where the islands and inlets of a broken coast would add up to one bright smear.
const EDGE_OPACITY = ["interpolate", ["linear"], ["zoom"], 2, 0.36, 4, 0.32, 6, 0.42, 8, 0.8];
const GLOW_WIDTH = ["interpolate", ["linear"], ["zoom"], 2, 2.5, 4, 6, 6, 10, 8, 16];
// The player's own rings are drawn a little bluer than their white badges, so rings and badges don't mix.
const RING_COLOR = ["match", ["get", "color"], WHITE, "#8fb4ff", ["get", "color"]];

// A circle radius from the smallest town to the largest city, half that at world zoom.
const bySize = (small, large) => {
    const r = ["+", small, ["*", ["get", "size"], large - small]];
    return ["interpolate", ["linear"], ["zoom"], 2, ["*", r, 0.5], 4.5, r, 7, ["*", r, 1.5]];
};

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
    ranges,
    cmdLines,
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
    return (
        <>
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
                }}
            />
            {/* The nations in the war, their borders lit in the color of where they stand. */}
            {layers.countries && (
                <Layer
                    id="nation-glow"
                    type="line"
                    source="countries"
                    source-layer="countries"
                    filter={["in", ["get", "GID_0"], ["literal", ownership.edge.ids]]}
                    layout={{"line-join": "round", "line-sort-key": ownership.edge.order}}
                    paint={{
                        "line-color": ownership.edge.color,
                        "line-width": GLOW_WIDTH,
                        "line-blur": GLOW_WIDTH,
                        "line-opacity": ["interpolate", ["linear"], ["zoom"], 2, 0.1, 4, 0.08, 6, 0.08, 8, 0.3],
                    }}
                />
            )}
            {layers.countries && (
                <Layer
                    id="nation-edge"
                    type="line"
                    source="countries"
                    source-layer="countries"
                    filter={["in", ["get", "GID_0"], ["literal", ownership.edge.ids]]}
                    layout={{"line-join": "round", "line-sort-key": ownership.edge.order}}
                    paint={{"line-color": ownership.edge.color, "line-width": EDGE_WIDTH, "line-opacity": EDGE_OPACITY}}
                />
            )}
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
                        paint={{"line-color": INK, "line-width": REGION_OWNER_LINE_WIDTH, "line-opacity": 0.55}}
                    />
                )}
                {/* Diplomacy filter: whole countries in the base colors but stronger, drawn
                    under the borders. */}
                {layers.diplomacy && (
                    <Layer
                        id="region-diplomacy"
                        type="fill"
                        source-layer="regions"
                        beforeId="country-line"
                        paint={{"fill-color": diplomacy.fill, "fill-opacity": REGION_DIPLO_OPACITY}}
                    />
                )}
                {layers.states && (
                    <Layer
                        id="region-all"
                        type="line"
                        source-layer="regions"
                        paint={{
                            "line-color": WHITE,
                            "line-opacity": 0.22,
                            "line-width": 0.6,
                        }}
                    />
                )}
                <Layer
                    id="region-hover"
                    type="line"
                    source-layer="regions"
                    filter={["==", ["get", "GID_0"], hoveredGid || "__none__"]}
                    paint={{"line-color": "#cfe0ff", "line-opacity": 0.38, "line-width": 1}}
                />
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
                            "heatmap-opacity": 0.8,
                            "heatmap-color": [
                                "interpolate",
                                ["linear"],
                                ["heatmap-density"],
                                0,
                                "rgba(43,100,240,0)",
                                0.15,
                                "rgba(43,100,240,0.4)",
                                0.4,
                                "#3d76ff",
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
                            "circle-radius": ["case", ["==", ["get", "cap"], 1], 2, 1.1],
                            "circle-color": "#dbe4f2",
                            "circle-opacity": 0.45,
                        }}
                    />
                </Source>
            )}
            {layers.radar && (
                <Source id="radar-src" type="geojson" data={radarFC}>
                    {/* Subtle covered-area tint under the ring. */}
                    <Layer
                        id="radar-fill"
                        type="fill"
                        paint={{"fill-color": ["get", "color"], "fill-opacity": 0.025}}
                    />
                    <Layer
                        id="radar-cov"
                        type="line"
                        paint={{
                            "line-color": ["get", "color"],
                            "line-opacity": 0.38,
                            "line-width": 1,
                            "line-dasharray": [3, 3],
                        }}
                    />
                </Source>
            )}
            {/* Expanding "ping" pulses over the coverage rings — animated sensor return. */}
            {layers.radar && <RadarPulse emitters={radarEmitters} globe={globe} />}
            {layers.defense && (
                <Source id="defall-src" type="geojson" data={defenseFC}>
                    <Layer id="defall-fill" type="fill" paint={{"fill-color": RING_COLOR, "fill-opacity": 0.045}} />
                    <Layer
                        id="defall-line"
                        type="line"
                        paint={{"line-color": RING_COLOR, "line-opacity": 0.42, "line-width": 1}}
                    />
                </Source>
            )}
            <Source id="ranges" type="geojson" data={ranges}>
                <Layer
                    id="range-fill"
                    type="fill"
                    filter={["!=", ["get", "radar"], 1]}
                    paint={{
                        "fill-color": ["get", "color"],
                        "fill-opacity": ["case", ["==", ["get", "sel"], 1], 0.05, 0.04],
                    }}
                />
                <Layer
                    id="range-line"
                    type="line"
                    filter={["!=", ["get", "radar"], 1]}
                    paint={{
                        "line-color": ["get", "color"],
                        "line-width": ["case", ["==", ["get", "sel"], 1], 1.4, 0.7],
                        "line-opacity": 0.6,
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
                        "line-width": 0.9,
                        "line-opacity": 0.5,
                        "line-dasharray": [3, 3],
                    }}
                />
            </Source>
            <Source id="cmd" type="geojson" data={cmdLines}>
                <Layer
                    id="cmd-line"
                    type="line"
                    paint={{
                        "line-color": teamColor(mySlot),
                        "line-width": 1.2,
                        "line-opacity": 0.45,
                        "line-dasharray": [2, 3],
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
                            "line-width": 1.6,
                            "line-opacity": 0.85,
                            "line-dasharray": [2, 1.6],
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
                            "circle-radius": ["case", ["==", ["get", "on"], 1], 3.4, 2.4],
                            "circle-color": planColor || WHITE,
                            "circle-opacity": ["case", ["==", ["get", "on"], 1], 0.95, 0.4],
                            "circle-stroke-color": INK,
                            "circle-stroke-width": 0.8,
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
                            "circle-radius": 7,
                            "circle-color": "rgba(0,0,0,0)",
                            "circle-stroke-color": planColor || WHITE,
                            "circle-stroke-width": 1.6,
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
                            "circle-radius": 5.5,
                            "circle-color": "rgba(0,0,0,0)",
                            "circle-stroke-color": planColor || WHITE,
                            "circle-stroke-width": 1.1,
                            "circle-stroke-opacity": 0.4,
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
                        "line-width": 1,
                        "line-opacity": 0.45,
                        "line-dasharray": [1, 2],
                    }}
                />
                <Layer
                    id="sail-dot"
                    type="circle"
                    filter={["==", ["get", "k"], "dot"]}
                    paint={{
                        "circle-radius": 3,
                        "circle-color": "transparent",
                        "circle-stroke-color": teamColor(mySlot),
                        "circle-stroke-width": 1.2,
                        "circle-opacity": 0.6,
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
                        "fill-color": "#b1bccd",
                        "fill-opacity": ["*", ["get", "intensity"], 0.13],
                    }}
                />
                <Layer
                    id="fallout-edge"
                    type="line"
                    paint={{
                        "line-color": DIM,
                        "line-width": 1,
                        "line-dasharray": [2, 2],
                        "line-opacity": ["*", ["get", "intensity"], 0.7],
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
                        "fill-opacity": ["*", ["get", "progress"], 0.26],
                    }}
                />
                <Layer
                    id="capture-ring"
                    type="line"
                    paint={{
                        "line-color": ["get", "color"],
                        "line-width": 1.4,
                        "line-dasharray": [3, 2],
                        "line-opacity": ["+", 0.35, ["*", ["get", "progress"], 0.55]],
                    }}
                />
            </Source>
            <Source id="live-src" type="geojson" data={liveFC}>
                {/* A dead city: scorched ground, a ring of embers still burning, and a black hole where
                    the lights were. */}
                <Layer
                    id="live-city-scorch"
                    type="circle"
                    filter={["==", ["get", "dead"], 1]}
                    paint={{
                        "circle-radius": bySize(15, 24),
                        "circle-color": INK,
                        "circle-blur": 0.75,
                        "circle-opacity": 0.85,
                    }}
                />
                <Layer
                    id="live-city-ember"
                    type="circle"
                    filter={["==", ["get", "dead"], 1]}
                    paint={{
                        "circle-radius": bySize(9, 14),
                        "circle-color": RED,
                        "circle-blur": 0.9,
                        "circle-opacity": 0.8,
                    }}
                />
                <Layer
                    id="live-city-ruin"
                    type="circle"
                    filter={["==", ["get", "dead"], 1]}
                    paint={{
                        "circle-radius": bySize(3.4, 5.4),
                        "circle-color": INK,
                        "circle-opacity": 0.95,
                        "circle-stroke-color": RED,
                        "circle-stroke-width": 1.5,
                    }}
                />
                {/* The light a living city throws, in its owner's color and as wide as it is big. */}
                <Layer
                    id="live-city-glow"
                    type="circle"
                    filter={["==", ["get", "dead"], 0]}
                    paint={{
                        "circle-radius": bySize(7, 17),
                        "circle-color": ["match", ["get", "color"], WHITE, "#6f9bff", ["get", "color"]],
                        "circle-blur": 1,
                        "circle-opacity": 0.55,
                    }}
                />
                {/* A damaged city gets a ring that grows thicker and redder as its health
                    falls. */}
                <Layer
                    id="live-city-health"
                    type="circle"
                    filter={["<", ["get", "vit"], 0.999]}
                    paint={{
                        "circle-radius": bySize(5.5, 8.5),
                        "circle-color": "rgba(0,0,0,0)",
                        "circle-stroke-width": ["interpolate", ["linear"], ["get", "vit"], 0, 3, 1, 0.6],
                        "circle-stroke-color": vitPaint(),
                        "circle-stroke-opacity": ["interpolate", ["linear"], ["get", "vit"], 0, 0.95, 0.9, 0.85, 1, 0],
                    }}
                />
                <Layer
                    id="live-cities"
                    type="circle"
                    filter={["==", ["get", "dead"], 0]}
                    paint={{
                        "circle-radius": bySize(1.9, 4.4),
                        "circle-color": ["get", "color"],
                        // A neutral city the player can take rings dim; the rest match the ground.
                        "circle-stroke-color": ["case", ["==", ["get", "neutral"], 1], DIM, INK],
                        "circle-stroke-width": ["case", ["==", ["get", "neutral"], 1], 1.1, 0.8],
                    }}
                />
            </Source>
        </>
    );
}
