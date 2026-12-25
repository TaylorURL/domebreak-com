import WorldMap from "../../../../components/maps/WorldMap.jsx";
import SkyLayer from "../../../../components/maps/SkyLayer.jsx";
import CountryLabels from "../../../../components/maps/CountryLabels.jsx";
import MapLayers from "./MapLayers.jsx";
import MapMarkers from "./MapMarkers.jsx";
import PlacementGhost from "./PlacementGhost.jsx";
import {sensorsCover} from "../../../../models/worlds/World.js";
import {WORLD_ZOOM} from "../../../../constants/games/GameConstants.js";

// The world map with its layers, markers and placement ghost, then the sky and country names over it.
export default function GameMap({
    w,
    mySlot,
    mapRef,
    ghostRef,
    globe,
    labels,
    view,
    mapData,
    bp,
    selectedCity,
    relation,
    teamColor,
    unitColor,
    unitHeading,
    labelOf,
    nationName,
    onMapClick,
    onCtx,
    onMove,
    onUnitClick,
    openUnitMenu,
}) {
    const {
        placing,
        moving,
        following,
        attackMode,
        disembarkId,
        selUnit,
        layers,
        hoveredGid,
        setHover,
        hoverPosRef,
        explosions,
        handleMap,
    } = view;
    const {
        ownership,
        diplomacy,
        backdropFC,
        liveFC,
        falloutFC,
        captureFC,
        mySensors,
        visUnits,
        radarFC,
        radarEmitters,
        defenseFC,
        popFC,
        ranges,
        cmdLines,
        sailLines,
        planArcsFC,
        planTargetsFC,
        planAttackersFC,
    } = mapData;

    return (
        <>
            <WorldMap
                globe={globe}
                onMap={handleMap}
                minZoom={WORLD_ZOOM.min}
                onMapClick={onMapClick}
                onContextMenu={onCtx}
                onMouseMove={onMove}
                cursor={placing || moving || following || attackMode || disembarkId ? "crosshair" : "grab"}
            >
                <MapLayers
                    layers={layers}
                    hoveredGid={hoveredGid}
                    ownership={ownership}
                    diplomacy={diplomacy}
                    popFC={popFC}
                    backdropFC={backdropFC}
                    radarFC={radarFC}
                    radarEmitters={radarEmitters}
                    defenseFC={defenseFC}
                    ranges={ranges}
                    cmdLines={cmdLines}
                    sailLines={sailLines}
                    falloutFC={falloutFC}
                    captureFC={captureFC}
                    liveFC={liveFC}
                    mySlot={mySlot}
                    teamColor={teamColor}
                    planArcsFC={planArcsFC}
                    planTargetsFC={planTargetsFC}
                    planAttackersFC={planAttackersFC}
                    planColor={bp.active?.color}
                    globe={globe}
                />
                <PlacementGhost ref={ghostRef} placing={placing} moving={moving} w={w} globe={globe} />
                <MapMarkers
                    selectedCity={selectedCity}
                    w={w}
                    mySlot={mySlot}
                    teamColor={teamColor}
                    visUnits={visUnits}
                    unitHeading={unitHeading}
                    unitColor={unitColor}
                    labelOf={labelOf}
                    nationName={nationName}
                    selUnit={selUnit}
                    onUnitClick={onUnitClick}
                    openUnitMenu={openUnitMenu}
                    setHover={setHover}
                    hoverPos={hoverPosRef.current}
                    placing={placing}
                    moving={moving}
                    explosions={explosions}
                />
            </WorldMap>
            <SkyLayer
                map={mapRef.current}
                mySlot={mySlot}
                relation={relation}
                projectiles={w.projectiles.filter((p) => p.slot === mySlot || p.seenBy?.includes(mySlot))}
                interceptors={w.interceptors.filter(
                    (it) => it.slot === mySlot || sensorsCover(mySensors, it.lng, it.lat),
                )}
                aircraft={visUnits.filter((u) => u.baseId && u.hp > 0 && (u.alt || 0) > 0.02)}
                tick={w.time}
            />
            <CountryLabels map={mapRef.current} labels={labels} />
        </>
    );
}
