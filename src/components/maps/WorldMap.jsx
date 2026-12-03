/*!
 * DomeBreak board. PMTiles tiles under a MapLibre renderer, with globe + flat
 * projection. Accepts children for overlays.
 *
 * Rendering stack (bottom -> top): deep-sea base, real Natural-Earth relief
 * (faded in only when zoomed in), depth-graded ocean from Natural-Earth
 * bathymetry (+ animated coastal shimmer / drifting isobaths), then the
 * political fills/borders which thin out on zoom-in so the real terrain reads.
 *
 * The board is black and white: a black ground, land in greys, borders as
 * hairlines. The political wash that says who owns what is painted on top of
 * the country-tint layer by whoever is driving the map.
 */
import {useCallback, useEffect, useMemo, useRef} from "react";
import maplibregl from "maplibre-gl";
import {Protocol} from "pmtiles";
// Under its own name rather than as `Map`. A default import called `Map` binds
// that name for the whole module, so `new Map()` anywhere in this file builds a
// React component instead of a map and throws on the way - and at module scope
// that takes the whole chunk down before the board ever mounts.
import MapGL from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import {startWater} from "../../services/maps/WaterAnimationService.js";
import {COUNTRY_FILL_OPACITY} from "../../constants/maps/MapPaintConstants.js";
import {WORLD_ZOOM} from "../../constants/game/GameConstants.js";

let pmtilesRegistered = false;

// Resolves once the page is being drawn again, or immediately if it already is.
// The abort signal releases the wait too, so a read the renderer has given up on
// never outlives the tile it was for.
function whenDrawn(signal) {
    if (typeof document === "undefined" || document.visibilityState !== "hidden") return Promise.resolve();
    return new Promise((resolve) => {
        const done = () => {
            document.removeEventListener("visibilitychange", onVisibility);
            signal?.removeEventListener?.("abort", done);
            resolve();
        };
        const onVisibility = () => {
            if (document.visibilityState !== "hidden") done();
        };
        document.addEventListener("visibilitychange", onVisibility);
        signal?.addEventListener?.("abort", done, {once: true});
    });
}

// The archive a tile URL is read out of, keyed exactly the way the pmtiles
// client keys its own reader map, so dropping a key here drops the reader that
// client would otherwise reuse.
const TILE_URL = /pmtiles:\/\/(.+)\/(\d+)\/(\d+)\/(\d+)/;

function archiveKey(url) {
    if (typeof url !== "string" || !url.startsWith("pmtiles://")) return null;
    const match = url.match(TILE_URL);
    return match ? match[1] : url.slice("pmtiles://".length);
}

// Which reader each archive is on. A failed read bumps the number, so a burst of
// tiles failing together replaces the reader once rather than once apiece.
const archiveGenerations = new Map();

function generationOf(key) {
    return key ? (archiveGenerations.get(key) ?? 0) : 0;
}

// Throws the reader for an archive away so the next read builds a fresh one.
//
// This is what makes the retry below mean anything. The reader holds the
// archive's header and directories in a promise cache that is written before the
// promise settles and is never cleared when it rejects, so one failed read
// leaves a rejected promise under that archive's key for the life of the page.
// Every later read then returns that same rejection with no request going out:
// the map never recovers on its own, and a retry against the same reader
// re-raises the first error rather than fetching anything. Replacing the reader
// is the only way to ask for the bytes again.
function resetArchive(protocol, key, generation) {
    if (!key || generationOf(key) !== generation) return;
    archiveGenerations.set(key, generation + 1);
    protocol.tiles.delete(key);
}

// A tile that failed to read is asked for once more before it counts as failed.
// The archives are ranged reads of a gzipped file, and WebKit drops a response
// already in flight when the page is hidden or navigated away from: the short
// body lands on the decompressor rather than on the network layer, so it
// surfaces as corrupt data rather than as a request that was cut off. The same
// bytes read again once the page is being drawn are whole, and a second failure
// is a real one and travels on untouched.
function readTile(protocol, tile, params, controller) {
    const signal = controller?.signal;
    const key = archiveKey(params?.url);
    const generation = generationOf(key);
    return Promise.resolve(tile(params, controller)).catch(async (err) => {
        if (signal?.aborted) throw err;
        await whenDrawn(signal);
        if (signal?.aborted) throw err;
        resetArchive(protocol, key, generation);
        return tile(params, controller);
    });
}

function ensurePmtiles() {
    if (pmtilesRegistered) return;
    const protocol = new Protocol();
    const tile = protocol.tile.bind(protocol);
    maplibregl.addProtocol("pmtiles", (params, controller) => readTile(protocol, tile, params, controller));
    pmtilesRegistered = true;
}

function tilesUrl(name) {
    // The vector tiles are large; the marketing site (a separate app) hosts them
    // off-origin and sets window.__DB_TILES_BASE__ to their base URL. In the game
    // this is unset, so tiles resolve from the app origin.
    const override = typeof window !== "undefined" ? window.__DB_TILES_BASE__ : null;
    const base = override || (typeof window !== "undefined" ? `${window.location.origin}/assets` : "/assets");
    return `pmtiles://${base}/${name}.pmtiles`;
}

function assetUrl(name) {
    const base = typeof window !== "undefined" ? window.location.origin : "";
    return `${base}/assets/${name}`;
}

// Web-Mercator clamp latitude — the relief image was reprojected to span exactly
// this, so its corners line up with the mercator vector tiles.
const MERC_LAT = 85.05112878;

// Ocean color by Natural-Earth depth band (0 = continental shelf, 6 = abyss).
// Bands nest and stack, so drawing shallow->deep yields the depth gradient.
// Neutral greys — black abyss up to a dark-grey continental shelf.
const OCEAN_DEPTH_COLOR = [
    "match",
    ["get", "depth"],
    0,
    "#2b2b2b",
    1,
    "#242424",
    2,
    "#1e1e1e",
    3,
    "#181818",
    4,
    "#131313",
    5,
    "#0e0e0e",
    6,
    "#080808",
    "#181818",
];

// Level-of-detail: far out keep the current flat command-map look; zooming in
// fades the real relief in and thins the political wash so terrain shows through.
const RELIEF_OPACITY = ["interpolate", ["linear"], ["zoom"], 3.2, 0, 3.9, 0.2, 5.5, 0.92];
const REGIONS_FILL_OPACITY = ["interpolate", ["linear"], ["zoom"], 3, 0.85, 4, 0.82, 5.5, 0.42];
// Far out, land is a light grey that clearly reads against the near-black ocean;
// as you zoom in and the real (desaturated) relief fades up, land settles darker.
const COUNTRY_FILL_COLOR = [
    "interpolate",
    ["linear"],
    ["zoom"],
    2,
    "#6e6e6e",
    3.2,
    "#4a4a4a",
    4.2,
    "#383838",
    5.5,
    "#2c2c2c",
];
const COUNTRY_LINE_COLOR = ["interpolate", ["linear"], ["zoom"], 2, "#9a9a9a", 4, "#666666", 6, "#444444"];
const COUNTRY_LINE_WIDTH = ["interpolate", ["linear"], ["zoom"], 2, 0.6, 6, 1.2];

function buildStyle(globe) {
    return {
        version: 8,
        // Bake the projection into the style so the very first painted frame is
        // already a globe (or flat). Without this, MapLibre renders one flat
        // mercator frame before onLoad's setProjection kicks in — the "flat
        // flashes before the globe" ugliness on the attract screen.
        projection: {type: globe ? "globe" : "mercator"},
        sources: {
            relief: {
                type: "image",
                // WebP at the same 4096 square as the JPEG it replaced, and 55% of
                // the bytes. The landing page serves this from its own origin on
                // first paint, where the JPEG was the largest thing on the page.
                url: assetUrl("relief.webp"),
                coordinates: [
                    [-180, MERC_LAT],
                    [180, MERC_LAT],
                    [180, -MERC_LAT],
                    [-180, -MERC_LAT],
                ],
            },
            bathymetry: {type: "geojson", data: assetUrl("bathymetry.geojson")},
            countries: {type: "vector", url: tilesUrl("countries")},
            regions: {type: "vector", url: tilesUrl("regions")},
        },
        layers: [
            {id: "bg", type: "background", paint: {"background-color": "#000000"}},
            // Real geography, fully desaturated to greyscale so it reads as a mono command map.
            {
                id: "relief",
                type: "raster",
                source: "relief",
                paint: {
                    "raster-opacity": RELIEF_OPACITY,
                    "raster-saturation": -1,
                    "raster-brightness-max": 0.82,
                    "raster-contrast": 0.08,
                    "raster-resampling": "linear",
                    "raster-fade-duration": 250,
                },
            },
            // Depth-graded ocean (opaque — also masks the relief's flat sea).
            {
                id: "ocean-depth",
                type: "fill",
                source: "bathymetry",
                paint: {"fill-color": OCEAN_DEPTH_COLOR, "fill-antialias": false},
            },
            // Animated coastal shimmer over the shallow shelf (opacity driven in WaterAnimationService.js).
            {
                id: "ocean-glow",
                type: "fill",
                source: "bathymetry",
                filter: ["<=", ["get", "depth"], 1],
                paint: {"fill-color": "#4a4a4a", "fill-opacity": 0.06},
            },
            // Drifting isobaths / coastline (translate + opacity driven in WaterAnimationService.js).
            {
                id: "ocean-contour",
                type: "line",
                source: "bathymetry",
                paint: {
                    "line-color": "#555555",
                    "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.4, 6, 1.1],
                    "line-opacity": 0.11,
                },
            },
            {
                id: "regions-fill",
                type: "fill",
                source: "regions",
                "source-layer": "regions",
                paint: {"fill-color": "#151515", "fill-opacity": REGIONS_FILL_OPACITY},
            },
            {
                id: "country-fill",
                type: "fill",
                source: "countries",
                "source-layer": "countries",
                paint: {"fill-color": COUNTRY_FILL_COLOR, "fill-opacity": COUNTRY_FILL_OPACITY},
            },
            // The political wash over the grey land. The colour that says where a
            // country stands is painted here at runtime (MapLayers in a match, the
            // scene itself on the menu and the landing page); it fades out as you
            // zoom in and the real relief takes over.
            {
                id: "country-tint",
                type: "fill",
                source: "countries",
                "source-layer": "countries",
                paint: {
                    "fill-color": "rgba(0,0,0,0.34)",
                    "fill-opacity": ["interpolate", ["linear"], ["zoom"], 2, 1, 3.4, 0.82, 5, 0],
                },
            },
            {
                id: "country-line",
                type: "line",
                source: "countries",
                "source-layer": "countries",
                paint: {
                    "line-color": COUNTRY_LINE_COLOR,
                    "line-width": COUNTRY_LINE_WIDTH,
                    "line-opacity": ["interpolate", ["linear"], ["zoom"], 2, 0.6, 5, 0.42],
                },
            },
        ],
    };
}

export default function WorldMap({
    globe = true,
    onMapClick,
    onMouseMove,
    onContextMenu,
    onMap,
    cursor = "grab",
    interactiveLayerIds,
    children,
    minZoom = WORLD_ZOOM.menuMin,
}) {
    const mapRef = useRef(null);
    const stopWater = useRef(null);
    // Seed the style's projection from the initial globe value so first paint is
    // correct. Runtime flat/globe toggles still go through setProjection below,
    // so the style itself is only built once (no source/layer churn on toggle).
    const initialGlobe = useRef(globe).current;
    const mapStyle = useMemo(() => buildStyle(initialGlobe), [initialGlobe]);
    ensurePmtiles();

    const applyProjection = useCallback(
        (map) => {
            try {
                map.setProjection({type: globe ? "globe" : "mercator"});
            } catch {
                /* older gl */
            }
        },
        [globe],
    );
    useEffect(() => {
        const map = mapRef.current?.getMap?.();
        if (map) applyProjection(map);
    }, [applyProjection]);
    useEffect(
        () => () => {
            stopWater.current?.();
        },
        [],
    );

    return (
        <MapGL
            ref={mapRef}
            initialViewState={{longitude: 12, latitude: 30, zoom: 2.2}}
            minZoom={minZoom}
            maxZoom={WORLD_ZOOM.max}
            mapStyle={mapStyle}
            attributionControl={false}
            dragRotate={false}
            interactiveLayerIds={interactiveLayerIds}
            onLoad={(e) => {
                try {
                    e.target.boxZoom.disable();
                    // Kill MapLibre's built-in keyboard nav: it zooms on +/- and pans on
                    // the arrows, which collides with the game's own bindings (+/- = game
                    // speed, WASD = pan, Z/X = zoom). The game owns every key.
                    e.target.keyboard.disable();
                } catch {
                    /* older gl */
                }
                applyProjection(e.target);
                stopWater.current = startWater(e.target);
                if (onMap) onMap(e.target);
            }}
            onClick={(e) => onMapClick && onMapClick(e)}
            onContextMenu={(e) => {
                e.originalEvent?.preventDefault?.();
                onContextMenu && onContextMenu(e);
            }}
            onMouseMove={(e) => onMouseMove && onMouseMove(e)}
            style={{position: "absolute", inset: 0}}
            cursor={cursor}
        >
            {children}
        </MapGL>
    );
}
