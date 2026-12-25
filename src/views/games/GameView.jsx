import {useMemo, useRef} from "react";
import ContextMenu from "./parts/hud/ContextMenu.jsx";
import {HOTBAR} from "../../constants/hotbar/HotbarConstants.js";
import {useHUDLayout} from "../../hooks/hud/useHUDLayout.js";
import {useBattlePlans} from "../../hooks/battle-plans/useBattlePlans.js";
import {useBattlePlanReconciler} from "../../hooks/battle-plans/useBattlePlanReconciler.js";
import {useGameSession} from "../../hooks/games/useGameSession.js";
import {useEventEffects} from "../../hooks/games/useEventEffects.js";
import {useGameViewState} from "../../hooks/games/useGameViewState.js";
import {useNationIdentity} from "../../hooks/games/useNationIdentity.js";
import {useWarPopups} from "../../hooks/games/useWarPopups.js";
import {useKeyboardControls} from "../../hooks/input/useKeyboardControls.js";
import {useMapClicks} from "../../hooks/input/useMapClicks.js";
import {useMapPointer} from "../../hooks/input/useMapPointer.js";
import {usePanControls} from "../../hooks/maps/usePanControls.js";
import {useUnitStats} from "../../hooks/games/useUnitStats.js";
import {useUnitHeading} from "../../hooks/maps/useUnitHeading.js";
import {usePlacementChecks} from "../../hooks/games/usePlacementChecks.js";
import {useContextMenus} from "../../hooks/menus/useContextMenus.js";
import {useMapData} from "../../hooks/maps/useMapData.js";
import {usePlacementRadar} from "../../hooks/maps/usePlacementRadar.js";
import GameHUD from "./parts/hud/GameHUD.jsx";
import ControlsOverlay from "./parts/overlays/ControlsOverlay.jsx";
import GameOverlays from "./parts/overlays/GameOverlays.jsx";
import BootCurtain from "./parts/overlays/BootCurtain.jsx";
import GameMap from "./parts/maps/GameMap.jsx";
import HoverPopups from "./parts/maps/HoverPopups.jsx";
import {unitLockReason, UNITS} from "../../models/worlds/World.js";
import {toGid3} from "../../constants/countries/ISO3Constants.js";
import {resolveKeys} from "../../utils/keybindings/KeybindingUtility.js";
import {sfx} from "../../services/audio/AudioService.js";
import SelectionPanel from "./parts/maps/SelectionPanel.jsx";

export default function GameView({
    world,
    net,
    globe,
    keys,
    onToggleGlobe,
    onPause,
    onLeave,
    backdrop,
    overlayOpen,
    labels,
    onGameEnd,
    meBadge,
}) {
    // Resolved control bindings — falls back to defaults if a caller omits them.
    const K = resolveKeys(keys);
    const [w, api] = useGameSession(world, net);
    const mySlot = w.mySlot;
    const myNation = w.nations.find((n) => n.slot === mySlot);
    const myGid = useMemo(() => toGid3(myNation?.iso), [myNation?.iso]);
    const mapRef = useRef(null);
    // PlacementGhost keeps its own position, set directly, so a mouse move never
    // re-renders GameView.
    const ghostRef = useRef(null);
    // MapLibre fires mousemove more than once a frame, so only the latest event is kept
    // and handled once per frame.
    const moveRAF = useRef(0);
    const lastMoveEvt = useRef(null);

    const view = useGameViewState({w, net, mySlot, myNation, mapRef});
    const {
        panel,
        setPanel,
        placing,
        setPlacing,
        moving,
        setMoving,
        following,
        setFollowing,
        selUnit,
        setSelUnit,
        selCity,
        setSelCity,
        attackMode,
        setAttackMode,
        layers,
        setLayers,
        mapReady,
        setExplosions,
        disembarkId,
        setDisembarkId,
        hover,
        hoverPosRef,
        setPins,
        helpOpen,
        setHelpOpen,
        playerListOpen,
        setPlayerListOpen,
        countryPopupSlot,
        setCountryPopupSlot,
        setErr,
        booting,
        spectating,
        eliminated,
        hudHidden,
    } = view;

    // Panel positions, sizes and visibility, saved on this machine only. It never changes
    // the game itself.
    const hudLayout = useHUDLayout();

    // Attack plans and the code that turns them into real orders. Plans are copied to the
    // world so they survive save and load and can be drafted in peacetime.
    const bp = useBattlePlans(w);
    useBattlePlanReconciler({
        world: w,
        api,
        mySlot,
        plans: bp.plans,
        onFired: (id, n) =>
            flash(n ? `Strike launched: ${n} on the way.` : "No units in range to fire.", n ? "info" : undefined),
    });

    const {relation, teamColor, unitColor, nationName, labelOf, armOf} = useNationIdentity({w, mySlot, myNation});
    // Selection-panel stat sheet — see useUnitStats.
    const unitStats = useUnitStats({w, mySlot, armOf});
    // Screen-space unit heading for map-marker rotation — see useUnitHeading.
    const unitHeading = useUnitHeading(mapRef);
    const flash = (m, kind = "err") => {
        sfx(kind === "err" ? "error" : "confirm");
        setErr({msg: m, kind});
        setTimeout(() => setErr(null), 1800);
    };
    const toggleLayer = (id) => setLayers((L) => ({...L, [id]: !L[id]}));
    // The hotbar, its 1-8 keys and the Build drawer all start a placement here. Picking the
    // same unit again cancels it.
    const armPlacing = (type) => {
        if (!type) return;
        if (placing === type) return setPlacing(null);
        const lock = unitLockReason(w, mySlot, type);
        if (lock) return flash(lock);
        setPlacing(type);
        setMoving(null);
        setSelUnit(null);
    };
    usePlacementRadar({w, placing, moving, layers, setLayers});
    // Placement/terrain validity checks — see usePlacementChecks.
    const {onLand, isSea, nearWater, placeError} = usePlacementChecks({mapRef, w, mySlot, myGid});

    // Right-click context-menu construction (cities + units) and the pin-add
    // helper they share — see useContextMenus.
    const {menu, setMenu, openCityMenu, openUnitMenu} = useContextMenus({
        w,
        mySlot,
        myNation,
        api,
        selUnit,
        relation,
        nationName,
        labelOf,
        teamColor,
        flash,
        setSelUnit,
        setAttackMode,
        setMoving,
        setFollowing,
        setPlacing,
        setDisembarkId,
        setPins,
    });

    // Battle audio + toast/explosion pipeline for fresh world.events — see
    // useEventEffects.
    useEventEffects({w, mySlot, mapRef, setErr, setExplosions, onGameEnd});

    const warPopups = useWarPopups({w, net, api, mySlot});
    const {hasWarPopup, warAlert, allyOfferPop} = warPopups;

    // Escape cascade, command-screen hotkeys, controls-reference toggle, game
    // speed hotkeys and keyboard zoom — see useKeyboardControls.
    useKeyboardControls({
        menu,
        setMenu,
        disembarkId,
        setDisembarkId,
        moving,
        setMoving,
        following,
        setFollowing,
        placing,
        setPlacing,
        attackMode,
        setAttackMode,
        panel,
        setPanel,
        playerListOpen,
        setPlayerListOpen,
        countryPopupSlot,
        setCountryPopupSlot,
        selUnit,
        setSelUnit,
        selCity,
        setSelCity,
        onPause,
        onHotbar: (i) => armPlacing(HOTBAR[i]?.type),
        overlayOpen,
        w,
        api,
        K,
        setHelpOpen,
        mapRef,
    });

    // Camera pan (WASD) — see usePanControls.
    usePanControls({globe, overlayOpen, K, mapRef});

    const mapData = useMapData({
        w,
        mySlot,
        mapRef,
        globe,
        layers,
        mapReady,
        labels,
        backdrop,
        panel,
        bp,
        selUnit,
        teamColor,
    });
    const {countryByGid, visUnits} = mapData;

    const onMove = useMapPointer({
        w,
        mySlot,
        myGid,
        mapRef,
        ghostRef,
        moveRAF,
        lastMoveEvt,
        view,
        isSea,
        nearWater,
    });
    const {onMapClick, onCtx, onUnitClick} = useMapClicks({
        w,
        api,
        mySlot,
        mapRef,
        view,
        flash,
        labelOf,
        onLand,
        placeError,
        setMenu,
        openCityMenu,
    });
    const goPin = (p) => mapRef.current?.flyTo?.({center: [p.lng, p.lat], zoom: 4, duration: 800});

    const selectedUnit = w.units.find((u) => u.id === selUnit);
    const movingUnit = w.units.find((u) => u.id === moving);
    const selectedCity = w.cities.find((c) => c.id === selCity);
    // The readout hides when a popup, menu or placement is up, and for the selected unit.
    // An open drawer doesn't hide it, since the map beside it still works.
    const warModal = !w.over && ((!net && hasWarPopup) || (net && !!allyOfferPop) || !!warAlert);
    const hoverMuted =
        !!placing ||
        !!moving ||
        !!menu ||
        countryPopupSlot != null ||
        playerListOpen ||
        helpOpen ||
        overlayOpen ||
        warModal ||
        (eliminated && !spectating) ||
        w.over;
    const shownHover =
        hoverMuted || (hover?.kind === "unit" && hover.id === selUnit && selectedUnit && !hudHidden) ? null : hover;
    const hoverEnt =
        shownHover &&
        (shownHover.kind === "unit"
            ? visUnits.find((u) => u.id === shownHover.id)
            : w.cities.find((c) => c.id === shownHover.id));

    return (
        <>
            <GameMap
                w={w}
                mySlot={mySlot}
                mapRef={mapRef}
                ghostRef={ghostRef}
                globe={globe}
                labels={labels}
                view={view}
                mapData={mapData}
                bp={bp}
                selectedCity={selectedCity}
                relation={relation}
                teamColor={teamColor}
                unitColor={unitColor}
                unitHeading={unitHeading}
                labelOf={labelOf}
                nationName={nationName}
                onMapClick={onMapClick}
                onCtx={onCtx}
                onMove={onMove}
                onUnitClick={onUnitClick}
                openUnitMenu={openUnitMenu}
            />

            <GameHUD
                w={w}
                api={api}
                net={net}
                mySlot={mySlot}
                myNation={myNation}
                keys={keys}
                meBadge={meBadge}
                view={view}
                hudLayout={hudLayout}
                bp={bp}
                movingUnit={movingUnit}
                isSea={isSea}
                flash={flash}
                goPin={goPin}
                armPlacing={armPlacing}
                toggleLayer={toggleLayer}
                globe={globe}
                onToggleGlobe={onToggleGlobe}
                onPause={onPause}
                onLeave={onLeave}
            />

            {selectedUnit && !hudHidden && (
                <SelectionPanel
                    selectedUnit={selectedUnit}
                    w={w}
                    myNation={myNation}
                    mySlot={mySlot}
                    api={api}
                    labelOf={labelOf}
                    teamColor={teamColor}
                    unitStats={unitStats}
                    moving={moving}
                    setMoving={setMoving}
                    following={following}
                    setFollowing={setFollowing}
                    setPlacing={setPlacing}
                    attackMode={attackMode}
                    setAttackMode={setAttackMode}
                    flash={flash}
                />
            )}
            {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
            {helpOpen && <ControlsOverlay keys={keys} onClose={() => setHelpOpen(false)} />}
            <HoverPopups
                hover={shownHover}
                hoverEnt={hoverEnt}
                pos={hoverPosRef.current}
                countryByGid={countryByGid}
                w={w}
                mySlot={mySlot}
                relation={relation}
                nationName={nationName}
                labelOf={labelOf}
                armOf={armOf}
                teamColor={teamColor}
            />

            <GameOverlays
                w={w}
                api={api}
                net={net}
                mySlot={mySlot}
                myNation={myNation}
                view={view}
                hudLayout={hudLayout}
                overlayOpen={overlayOpen}
                warPopups={warPopups}
                onPause={onPause}
                onLeave={onLeave}
            />

            <BootCurtain booting={booting} myNation={myNation} />
        </>
    );
}
