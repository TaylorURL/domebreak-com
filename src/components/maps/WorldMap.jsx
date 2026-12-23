/*! The game map (MapLibre with PMTiles, globe or flat). Layers from bottom to top: sea, terrain (only when
 * zoomed in), ocean by depth, the graticule, then country fills, their inner edges and the borders. */
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef} from "react";
import maplibregl from "maplibre-gl";
import {Protocol} from "pmtiles";
// Not imported as `Map`: that name would hide the built-in Map, so `new Map()` in this file would throw
// and break the whole map.
import MapGL from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import {startGlobeAtmosphere} from "../../services/maps/GlobeAtmosphereService.js";
import {
    BARE_LAND,
    BORDER_INK,
    BORDER_OPACITY,
    BORDER_WIDTH,
    COUNTRY_FILL_OPACITY,
    COUNTRY_TINT_OPACITY,
    EDGE_OFFSET,
    EDGE_OPACITY,
    EDGE_WIDTH,
    GRATICULE_LINE,
    LAND_TONES,
    SEA,
    SEA_DEPTHS,
    SHELF_LINE,
} from "../../constants/maps/MapPaintConstants.js";
import {nationToneColor} from "../../utils/maps/NationToneUtility.js";
import {NEUTRAL_LINE} from "../../utils/maps/PoliticalTintUtility.js";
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

const OCEAN_DEPTH_COLOR = ["match", ["get", "depth"], ...SEA_DEPTHS.flatMap((c, depth) => [depth, c]), SEA];

// Relief only shows close in, through the thinned land fill, and never goes again. The picture softens as it is
// enlarged, so closer in it gets more contrast, and darker so the land keeps its owner's color.
const RELIEF_CONTRAST = ["interpolate", ["linear"], ["zoom"], 5, 0.35, 7, 0.8];
const RELIEF_BRIGHTNESS = ["interpolate", ["linear"], ["zoom"], 5, 0.8, 6.2, 0.5, 7, 0.42];
const RELIEF_OPACITY = ["interpolate", ["linear"], ["zoom"], 3.6, 0, 4.8, 0.9, 5.2, 0.9, 8, 0.9];

// Meridians and parallels every 15 degrees, bent into short steps so they curve with the globe.
const GRATICULE = {
    type: "FeatureCollection",
    features: [
        ...Array.from({length: 24}, (_, i) => Array.from({length: 33}, (__, k) => [i * 15 - 180, k * 5 - 80])),
        ...Array.from({length: 11}, (_, i) => Array.from({length: 73}, (__, k) => [k * 5 - 180, i * 15 - 75])),
    ].map((coordinates) => ({type: "Feature", properties: {}, geometry: {type: "LineString", coordinates}})),
};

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
            graticule: {type: "geojson", data: GRATICULE},
            countries: {type: "vector", url: tilesUrl("countries")},
            regions: {type: "vector", url: tilesUrl("regions")},
        },
        layers: [
            {id: "bg", type: "background", paint: {"background-color": SEA}},
            {
                id: "relief",
                type: "raster",
                source: "relief",
                minzoom: 3.5,
                paint: {
                    "raster-opacity": RELIEF_OPACITY,
                    "raster-saturation": -1,
                    "raster-brightness-max": RELIEF_BRIGHTNESS,
                    "raster-contrast": RELIEF_CONTRAST,
                    "raster-resampling": "linear",
                    "raster-fade-duration": 250,
                },
            },
            // Opaque, so it also masks the relief's flat sea.
            {
                id: "ocean-depth",
                type: "fill",
                source: "bathymetry",
                paint: {"fill-color": OCEAN_DEPTH_COLOR, "fill-antialias": false},
            },
            {
                id: "graticule",
                type: "line",
                source: "graticule",
                paint: {"line-color": GRATICULE_LINE, "line-width": 1},
            },
            // The edge of the continental shelf, one step out from every coast.
            {
                id: "ocean-contour",
                type: "line",
                source: "bathymetry",
                filter: ["==", ["get", "depth"], 1],
                paint: {"line-color": SHELF_LINE, "line-width": 0.8},
            },
            // Bare land, for when the Country Fill layer is off; the solid country fill hides it otherwise.
            {
                id: "regions-fill",
                type: "fill",
                source: "regions",
                "source-layer": "regions",
                layout: {visibility: "none"},
                paint: {"fill-color": BARE_LAND},
            },
            {
                id: "country-fill",
                type: "fill",
                source: "countries",
                "source-layer": "countries",
                paint: {
                    "fill-color": nationToneColor(LAND_TONES),
                    "fill-opacity": COUNTRY_FILL_OPACITY,
                    "fill-antialias": false,
                },
            },
            // Relation colors, set while running by whoever drives the map.
            {
                id: "country-tint",
                type: "fill",
                source: "countries",
                "source-layer": "countries",
                paint: {
                    "fill-color": "rgba(0,0,0,0)",
                    "fill-opacity": COUNTRY_TINT_OPACITY,
                    "fill-antialias": false,
                },
            },
            // The bright edge just inside each border, in the relation's color.
            {
                id: "country-line",
                type: "line",
                source: "countries",
                "source-layer": "countries",
                layout: {"line-join": "round"},
                paint: {
                    "line-color": NEUTRAL_LINE,
                    "line-width": EDGE_WIDTH,
                    "line-offset": EDGE_OFFSET,
                    "line-opacity": EDGE_OPACITY,
                },
            },
            {
                id: "country-border",
                type: "line",
                source: "countries",
                "source-layer": "countries",
                paint: {
                    "line-color": BORDER_INK,
                    "line-width": BORDER_WIDTH,
                    "line-opacity": BORDER_OPACITY,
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
    const stopAtmosphere = useRef(null);
    const mounted = useRef(false);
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
    useLayoutEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);
    useEffect(
        () => () => {
            stopAtmosphere.current?.();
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
                stopAtmosphere.current = startGlobeAtmosphere(e.target);
                if (onMap) onMap(e.target);
            }}
            // A screen left before its map is built makes the library fail on the missing container; that one is harmless.
            onError={(e) => mounted.current && console.error(e.error ?? e)}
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
