// Follows the mouse over the map: the placement ghost, the hovered country and the hover readout.
import {useEffect} from "react";
/* eslint-disable react-hooks/exhaustive-deps */
import {inTerritory, placementBlocked, UNITS} from "../../models/worlds/World.js";
import {CITY_LAYERS} from "../../constants/maps/MapLayerConstants.js";

// Below this zoom, hovering a country shows a whole-country readout instead of a city.
const COUNTRY_ZOOM = 4.2;

export function useMapPointer({w, mySlot, myGid, mapRef, ghostRef, moveRAF, lastMoveEvt, view, isSea, nearWater}) {
    const {placing, moving, hoveredGid, setHoveredGid, setHover, hoverPosRef, mapReady} = view;

    // The work for one mouse move: placement check, ghost position and hover readout. Runs
    // at most once per frame.
    const processMove = (e) => {
        const m = mapRef.current;
        if (!m) return;
        const feats = m.queryRenderedFeatures(e.point, {layers: ["country-fill"]});
        const gid = feats[0]?.properties?.GID_0 || null;
        const activeType = placing || (moving && w.units.find((u) => u.id === moving)?.type);
        if (activeType) {
            const orbital = !!UNITS[activeType]?.orbital;
            let valid;
            if (orbital) {
                // Satellites can go anywhere, and the spacing check doesn't apply to them.
                valid = true;
            } else {
                const onLandHere = feats.length > 0,
                    inTerr = inTerritory(w, mySlot, e.lngLat.lng, e.lngLat.lat);
                const myLandHere = myGid ? feats.some((f) => f.properties?.GID_0 === myGid) : onLandHere && inTerr;
                // A marching ground unit may head anywhere on land (same freedom ships
                // have at sea); placement and paid relocation stay territory-bound.
                const marching = moving && UNITS[activeType]?.landSpeed;
                const terrainOk = marching
                    ? onLandHere
                    : UNITS[activeType]?.coastal
                      ? myLandHere && nearWater(e)
                      : isSea(activeType)
                        ? !onLandHere && inTerr
                        : myLandHere;
                valid = terrainOk && !placementBlocked(w, e.lngLat.lng, e.lngLat.lat, moving || null);
            }
            ghostRef.current?.update(e.lngLat.lng, e.lngLat.lat, valid);
        }
        if (gid !== hoveredGid) setHoveredGid(gid);
        // Zoomed out shows the country, zoomed in the city. setHover keeps the same object
        // when nothing changed, and placing or moving a unit turns hover off.
        if (!placing && !moving) {
            hoverPosRef.current.x = e.originalEvent.clientX;
            hoverPosRef.current.y = e.originalEvent.clientY;
            if (m.getZoom() < COUNTRY_ZOOM) {
                if (gid) setHover((h) => (h && h.kind === "country" && h.gid === gid ? h : {kind: "country", gid}));
                else setHover((h) => (h && h.kind === "country" ? null : h));
            } else {
                const cf = m.queryRenderedFeatures(e.point, {layers: CITY_LAYERS})[0];
                if (cf) {
                    const id = cf.properties.id;
                    setHover((h) => (h && h.kind === "city" && h.id === id ? h : {kind: "city", id}));
                } else setHover((h) => (h && (h.kind === "city" || h.kind === "country") ? null : h));
            }
        } else setHover(null);
    };
    const onMove = (e) => {
        lastMoveEvt.current = e;
        if (moveRAF.current) return;
        moveRAF.current = requestAnimationFrame(() => {
            moveRAF.current = 0;
            const e2 = lastMoveEvt.current;
            lastMoveEvt.current = null;
            if (e2) processMove(e2);
        });
    };
    useEffect(
        () => () => {
            if (moveRAF.current) cancelAnimationFrame(moveRAF.current);
        },
        [],
    );
    // Clears the readout when the pointer leaves the map or the camera moves. A queued move
    // is dropped too, or it would bring the old card back.
    useEffect(() => {
        const m = mapRef.current;
        if (!m) return;
        const clear = () => {
            lastMoveEvt.current = null;
            setHover(null);
        };
        const box = m.getContainer();
        box.addEventListener("mouseleave", clear);
        m.on("movestart", clear);
        return () => {
            box.removeEventListener("mouseleave", clear);
            m.off("movestart", clear);
        };
    }, [mapReady]);

    return onMove;
}
