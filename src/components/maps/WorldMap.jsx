/*! The game map (MapLibre with PMTiles, globe or flat), drawn as a dark chart. Layers from bottom to top:
 * sea base, terrain (only when zoomed in), ocean by depth, graticule, country fills and borders, globe light. */
import {useCallback, useEffect, useMemo, useRef} from "react";
import maplibregl from "maplibre-gl";
import {Protocol} from "pmtiles";
// Not imported as `Map`: that name would hide the built-in Map, so `new Map()` in this file would throw
// and break the whole map.
import MapGL from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import {addGlobeShade} from "../../services/maps/GlobeShadeService.js";
import {addMapPatterns} from "../../services/maps/MapPatternService.js";
import {graticule} from "../../utils/maps/GraticuleUtility.js";
import {
    COUNTRY_FILL_OPACITY,
    COUNTRY_LINE_OPACITY,
    COUNTRY_LINE_WIDTH,
    COUNTRY_TINT_OPACITY,
} from "../../constants/maps/MapPaintConstants.js";
import {NEUTRAL_LINE, NEUTRAL_TINT} from "../../utils/maps/PoliticalTintUtility.js";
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

// Ocean slate by depth band, from the pale shelf (0) to the deepest water (6).
const OCEAN_DEPTH_COLOR = [
    "match",
    ["get", "depth"],
    0,
    "#26405a",
    1,
    "#21394f",
    2,
    "#1c3246",
    3,
    "#192c3e",
    4,
    "#162737",
    5,
    "#132230",
    6,
    "#101d2a",
    "#192c3e",
];

// Level-of-detail: far out keep the current flat command-map look; zooming in
// fades the real relief in and thins the political wash so terrain shows through.
// Past zoom 6 one pixel of the relief picture covers dozens on screen, so it gives way to flat land.
const RELIEF_OPACITY = ["interpolate", ["linear"], ["zoom"], 2.4, 0.35, 3.6, 0.85, 5, 1, 5.4, 1, 6.2, 0];
const REGIONS_FILL_OPACITY = ["interpolate", ["linear"], ["zoom"], 3, 0.85, 4, 0.82, 5.5, 0.36, 6.5, 0.12];
// Land is darker than the sea, as on a night chart, so the tint that says whose it is stands out.
const COUNTRY_FILL_COLOR = "#0e151d";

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
            graticule: {type: "geojson", data: graticule()},
            countries: {type: "vector", url: tilesUrl("countries")},
            regions: {type: "vector", url: tilesUrl("regions")},
        },
        layers: [
            {id: "bg", type: "background", paint: {"background-color": "#192c3e"}},
            // Real geography, fully desaturated so only its light and shade show through the land.
            {
                id: "relief",
                type: "raster",
                source: "relief",
                paint: {
                    "raster-opacity": RELIEF_OPACITY,
                    "raster-saturation": -1,
                    "raster-brightness-max": ["interpolate", ["linear"], ["zoom"], 4, 0.62, 5.2, 0.48, 6.6, 0.4],
                    "raster-contrast": ["interpolate", ["linear"], ["zoom"], 5, 0.34, 6.6, 0.22],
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
            // Depth contours. They are still: a map that never moves by itself only repaints when the
            // battle does.
            {
                id: "ocean-contour",
                type: "line",
                source: "bathymetry",
                paint: {
                    "line-color": "#5b7f9f",
                    "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.35, 6, 0.8],
                    "line-opacity": ["interpolate", ["linear"], ["zoom"], 1.5, 0.12, 3.5, 0.26, 6, 0.3],
                },
            },
            {
                id: "graticule",
                type: "line",
                source: "graticule",
                filter: ["==", ["get", "fine"], 0],
                paint: {
                    "line-color": "#a9c9ea",
                    "line-width": ["case", ["==", ["get", "zero"], 1], 1, 0.6],
                    "line-opacity": ["case", ["==", ["get", "zero"], 1], 0.26, 0.13],
                },
            },
            {
                id: "graticule-fine",
                type: "line",
                source: "graticule",
                minzoom: 4.2,
                filter: ["==", ["get", "fine"], 1],
                paint: {"line-color": "#a9c9ea", "line-width": 0.5, "line-opacity": 0.08},
            },
            {
                id: "regions-fill",
                type: "fill",
                source: "regions",
                "source-layer": "regions",
                paint: {"fill-color": "#0e151d", "fill-opacity": REGIONS_FILL_OPACITY},
            },
            {
                id: "country-fill",
                type: "fill",
                source: "countries",
                "source-layer": "countries",
                paint: {"fill-color": COUNTRY_FILL_COLOR, "fill-opacity": COUNTRY_FILL_OPACITY},
            },
            // Country colors, set while running by whoever drives the map. They thin as the map zooms in and
            // the terrain shows, but never go, so land says whose it is at every zoom.
            {
                id: "country-tint",
                type: "fill",
                source: "countries",
                "source-layer": "countries",
                paint: {
                    "fill-color": NEUTRAL_TINT,
                    "fill-opacity": COUNTRY_TINT_OPACITY,
                },
            },
            {
                id: "country-line",
                type: "line",
                source: "countries",
                "source-layer": "countries",
                paint: {
                    "line-color": NEUTRAL_LINE,
                    "line-width": COUNTRY_LINE_WIDTH,
                    "line-opacity": COUNTRY_LINE_OPACITY,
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
                addMapPatterns(e.target);
                addGlobeShade(e.target);
                if (onMap) onMap(e.target);
            }}
            onStyleData={(e) => addMapPatterns(e.target)}
            onClick={(e) => onMapClick && onMapClick(e)}
            onContextMenu={(e) => {
                e.originalEvent?.preventDefault?.();
                onContextMenu && onContextMenu(e);
            }}
            onMouseMove={(e) => onMouseMove && onMouseMove(e)}
            style={{position: "absolute", inset: 0, background: "#05080c"}}
            cursor={cursor}
        >
            {children}
        </MapGL>
    );
}
