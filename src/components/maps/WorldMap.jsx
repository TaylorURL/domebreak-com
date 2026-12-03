/*! The game map (MapLibre with PMTiles, globe or flat), in black and white. Layers from bottom to top:
 * black base, terrain (only when zoomed in), ocean by depth, then country fills and borders. */
import {useCallback, useEffect, useMemo, useRef} from "react";
import maplibregl from "maplibre-gl";
import {Protocol} from "pmtiles";
// Not imported as `Map`: that name would hide the built-in Map, so `new Map()` in this file would throw
// and break the whole map.
import MapGL from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import {startWater} from "../../services/maps/WaterAnimationService.js";
import {COUNTRY_FILL_OPACITY} from "../../constants/maps/MapPaintConstants.js";
import {WORLD_ZOOM} from "../../constants/games/GameConstants.js";

let pmtilesRegistered = false;

// Resolves once the page is visible again (or right away if it is), or when the tile request is cancelled.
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

// Which tile file a URL reads from, keyed the same way pmtiles keys its readers, so the key can remove
// the right reader.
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

// Drops a file's reader so the next read makes a new one. A pmtiles reader keeps a failed read cached forever,
// so without this a retry would just repeat the same error without fetching.
function resetArchive(protocol, key, generation) {
    if (!key || generationOf(key) !== generation) return;
    archiveGenerations.set(key, generation + 1);
    protocol.tiles.delete(key);
}

// A failed tile is read once more once the page is visible. WebKit cuts off downloads while the page is
// hidden, which shows up as corrupt data; a second failure is real and is passed on.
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
    // The website hosts the large tile files elsewhere and sets window.__DB_TILES_BASE__; the game leaves it
    // unset and loads them from its own origin.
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

// Ocean grey by depth band, from dark grey at the shelf (0) to black in the deepest water (6).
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
        // Set here so the first frame is already a globe; otherwise one flat frame flashes before onLoad
        // switches it.
        projection: {type: globe ? "globe" : "mercator"},
        sources: {
            relief: {
                type: "image",
                // WebP is 55% the size of the old JPEG, which was the largest file on the landing page.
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
            // Country colors, set while running by whoever drives the map. They fade out as the map zooms in
            // and the terrain shows.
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
    // The style is built once with the starting projection; later switches go through setProjection.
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
                    // MapLibre's own keys (+/- and arrows) clash with the game's key bindings, so they are off.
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
