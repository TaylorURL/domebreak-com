/*! The game map (MapLibre with PMTiles, globe or flat): the Earth at dusk. Layers from bottom to top: the
 * baked planet (sea floor, land relief and city lights), the day and night wash, country fills and borders. */
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef} from "react";
import maplibregl from "maplibre-gl";
import {Protocol} from "pmtiles";
// Not imported as `Map`: that name would hide the built-in Map, so `new Map()` in this file would throw
// and break the whole map.
import MapGL from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import {nightShade, startAtmosphere} from "../../services/maps/AtmosphereService.js";
import {prepareSprites} from "../../services/maps/EffectSpriteService.js";
import {COUNTRY_FILL_OPACITY, COUNTRY_TINT_OPACITY} from "../../constants/maps/MapPaintConstants.js";
import {markScaleAt} from "../../utils/maps/MarkScaleUtility.js";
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
    return `pmtiles://${assetBase()}/${name}.pmtiles`;
}

function assetBase() {
    const override = typeof window !== "undefined" ? window.__DB_TILES_BASE__ : null;
    return override || (typeof window !== "undefined" ? `${window.location.origin}/assets` : "/assets");
}

// Web-Mercator clamp latitude, so the night picture lines up with the map tiles.
const MERC_LAT = 85.05112878;

const COUNTRY_LINE_WIDTH = ["interpolate", ["linear"], ["zoom"], 2, 0.5, 6, 1.1];

// Set as CSS variables on the map, so zooming resizes every marker without a React render.
function scaleWithZoom(map) {
    const scale = markScaleAt(map.getZoom());
    const style = map.getContainer().style;
    const unit = scale.unit.toFixed(2),
        fx = scale.burst.toFixed(2);
    // Every marker restyles when these change, so a zoom that lands on the same step writes nothing.
    if (style.getPropertyValue("--db-unit-scale") !== unit) style.setProperty("--db-unit-scale", unit);
    if (style.getPropertyValue("--db-fx-scale") !== fx) style.setProperty("--db-fx-scale", fx);
}

// The longitude the opening view of the menu and lobby stands over.
const START_LNG = 12;
const GRAIN_ZOOM = 4.6;

function buildStyle(globe) {
    return {
        version: 8,
        // Set here so the first frame is already a globe; otherwise one flat frame flashes before onLoad
        // switches it.
        projection: {type: globe ? "globe" : "mercator"},
        sources: {
            // Eight thousand pixels around, cut into tiles so only the part on screen is held in memory.
            earth: {type: "raster", url: tilesUrl("earth"), tileSize: 512},
            night: {
                type: "image",
                url: nightShade(START_LNG),
                coordinates: [
                    [-180, MERC_LAT],
                    [180, MERC_LAT],
                    [180, -MERC_LAT],
                    [-180, -MERC_LAT],
                ],
            },
            // One seamless picture used for every tile. It keeps the ground crisp close in, where the Earth picture
            // runs out of detail.
            grain: {type: "raster", tiles: [`${assetBase()}/land-grain.webp`], tileSize: 512, minzoom: 5, maxzoom: 7},
            countries: {type: "vector", url: tilesUrl("countries")},
        },
        layers: [
            {id: "bg", type: "background", paint: {"background-color": "#070f1d"}},
            {
                id: "relief",
                type: "raster",
                source: "earth",
                paint: {"raster-resampling": "linear", "raster-fade-duration": 200},
            },
            {
                id: "grain",
                type: "raster",
                source: "grain",
                minzoom: GRAIN_ZOOM,
                paint: {
                    "raster-opacity": ["interpolate", ["linear"], ["zoom"], GRAIN_ZOOM, 0, 5.6, 0.4, 7, 0.75],
                    "raster-fade-duration": 200,
                },
            },
            {id: "night", type: "raster", source: "night", paint: {"raster-fade-duration": 0}},
            // Its edge is sharp at any zoom, so it keeps the coast crisp where the picture softens.
            {
                id: "country-fill",
                type: "fill",
                source: "countries",
                "source-layer": "countries",
                paint: {"fill-color": "#2a3547", "fill-opacity": COUNTRY_FILL_OPACITY},
            },
            // Country colors, set while running by whoever drives the map.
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
                    "line-opacity": ["interpolate", ["linear"], ["zoom"], 2, 0.55, 5, 0.7],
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
            stopAtmosphere.current?.();
        },
        [],
    );

    const left = useRef(false);
    useLayoutEffect(() => {
        left.current = false;
        return () => {
            left.current = true;
        };
    }, []);

    return (
        <MapGL
            ref={mapRef}
            initialViewState={{longitude: START_LNG, latitude: 30, zoom: 2.2}}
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
                stopAtmosphere.current = startAtmosphere(e.target);
                prepareSprites();
                scaleWithZoom(e.target);
                e.target.on("zoom", () => scaleWithZoom(e.target));
                if (onMap) onMap(e.target);
            }}
            onError={(e) => {
                // A screen left before the map library is ready has no element to draw in, which is no fault.
                if (!left.current) console.error(e.error);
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
