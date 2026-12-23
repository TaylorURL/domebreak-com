import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import WorldMap from "../../components/maps/WorldMap.jsx";
import StatusStrip from "./parts/hud/StatusStrip.jsx";
import Dock from "./parts/hud/Dock.jsx";
import Drawer from "./parts/hud/Drawer.jsx";
import AlertStack from "./parts/hud/AlertStack.jsx";
import CommandDeck from "./parts/hud/CommandDeck.jsx";
import LayerToggles from "./parts/hud/LayerToggles.jsx";
import EventLog from "./parts/hud/EventLog.jsx";
import ObjectiveTracker from "./parts/hud/ObjectiveTracker.jsx";
import NationSummary from "./parts/hud/NationSummary.jsx";
import ThreatTimeline from "../../components/strikes/ThreatTimeline.jsx";
import NationPanel from "./parts/hud/NationPanel.jsx";
import WarOutcomeModal from "./parts/hud/WarOutcomeModal.jsx";
import ChatBox from "./parts/hud/ChatBox.jsx";
import SkyLayer from "../../components/maps/SkyLayer.jsx";
import CountryLabels from "../../components/maps/CountryLabels.jsx";
import ContextMenu from "./parts/hud/ContextMenu.jsx";
import PinnedBar from "./parts/hud/PinnedBar.jsx";
import AdjustablePanel from "./parts/hud/AdjustablePanel.jsx";
import HUDLayoutMenu from "./parts/hud/HUDLayoutMenu.jsx";
import {HOTBAR} from "../../constants/hotbar/HotbarConstants.js";
import BattlePlanPanel from "./parts/drawer/BattlePlanPanel.jsx";
import GoalsPanel from "./parts/drawer/GoalsPanel.jsx";
import LogPanel from "./parts/drawer/LogPanel.jsx";
import {useHUDLayout} from "../../hooks/hud/useHUDLayout.js";
import {HUD_PANELS} from "../../services/hud/HUDLayoutService.js";
import {useBattlePlans} from "../../hooks/battle-plans/useBattlePlans.js";
import {useBattlePlanReconciler} from "../../hooks/battle-plans/useBattlePlanReconciler.js";
import Icon from "../../components/icons/Icon.jsx";
import Flag from "../../components/icons/Flag.jsx";
import {useGameSession} from "../../hooks/games/useGameSession.js";
import {useEventHistory} from "../../hooks/games/useEventHistory.js";
import {useHUDRoom} from "../../hooks/hud/useHUDRoom.js";
import {useUnitGroups} from "../../hooks/maps/useUnitGroups.js";
import {unwrapLng} from "../../utils/geo/GeoUtility.js";
import {orbitLiftOf, sideOfColor} from "../../utils/maps/UnitMarkUtility.js";
import {useStrikes} from "../../hooks/games/useStrikes.js";
import {useWindowInsets} from "../../hooks/windows/useWindowInsets.js";
import {useEventEffects} from "../../hooks/games/useEventEffects.js";
import {useWarAlerts} from "../../hooks/games/useWarAlerts.js";
import {useWindowEvent} from "../../hooks/lifecycle/useWindowEvent.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";
import {useKeyboardControls} from "../../hooks/input/useKeyboardControls.js";
import {usePanControls} from "../../hooks/maps/usePanControls.js";
import {useUnitStats} from "../../hooks/games/useUnitStats.js";
import {useUnitHeading} from "../../hooks/maps/useUnitHeading.js";
import {usePlacementChecks} from "../../hooks/games/usePlacementChecks.js";
import {useContextMenus} from "../../hooks/menus/useContextMenus.js";
import {useMapBoot} from "../../hooks/maps/useMapBoot.js";
import {useImpactMarks} from "../../hooks/maps/useImpactMarks.js";
import {useMapVisualEffects} from "../../hooks/maps/useMapVisualEffects.js";
import {button, miniButton, overlay, card, sub} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import ProductionPanel from "./parts/drawer/ProductionPanel.jsx";
import DiplomacyPanel from "./parts/drawer/DiplomacyPanel.jsx";
import ControlsOverlay from "./parts/overlays/ControlsOverlay.jsx";
import PlayerListOverlay from "./parts/overlays/PlayerListOverlay.jsx";
import CountryInfoPopup from "./parts/overlays/CountryInfoPopup.jsx";
import UnitRoom from "./parts/maps/UnitRoom.jsx";
import MapLayers from "./parts/maps/MapLayers.jsx";
import MapMarkers from "./parts/maps/MapMarkers.jsx";
import PlacementGhost from "./parts/maps/PlacementGhost.jsx";
import HoverPopups from "./parts/maps/HoverPopups.jsx";
import {
    armamentOf,
    isActive,
    inTerritory,
    placementBlocked,
    planPreview,
    radarRangeOf,
    sensorsCover,
    unitLabel,
    unitLockReason,
    UNITS,
} from "../../models/worlds/World.js";
import {toGid3} from "../../constants/countries/ISO3Constants.js";
import {WORLD_ZOOM} from "../../constants/games/GameConstants.js";
import {resolveKeys} from "../../utils/keybindings/KeybindingUtility.js";
import {sfx} from "../../services/audio/AudioService.js";
import {useLiveLayers} from "../../hooks/maps/useLiveLayers.js";
import {useOwnershipLayer} from "../../hooks/maps/useOwnershipLayer.js";
import {useDiplomacyLayer} from "../../hooks/maps/useDiplomacyLayer.js";
import {SOLID} from "../../utils/maps/PoliticalTintUtility.js";
import CityPanel from "./parts/maps/CityPanel.jsx";
import SelectionPanel from "./parts/maps/SelectionPanel.jsx";
import TitleBarDrag from "../../components/app-shell/TitleBarDrag.jsx";

// The desktop shell, where the status strip doubles as the window's title bar.
const DESKTOP = typeof window !== "undefined" && !!window.dbShell;

// A targeting prompt under the top row: what the next click will do, and
// the control that calls it off.
const PROMPT =
    "flex items-center gap-3 min-h-[40px] px-4 py-[6px] bg-panel border-b border-line text-text text-[13px] pointer-events-auto";

// Centers the camera on the part of the map the docked panels leave open.
function padToPanels(m) {
    const px = (name) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
    safeMap(m, (mm) =>
        mm.setPadding({left: px("--col"), top: px("--top"), bottom: px("--time") + px("--deck"), right: 0}),
    );
}

// What the drawer is called when the dock opens it, for the region label.
const DRAWER_LABEL = {
    production: "Build",
    battle: "Plan",
    diplomacy: "Talks",
    nation: "Nation",
    goals: "Goals",
    log: "Log",
};

const CITY_LAYERS = ["live-cities"];
// Below this zoom, hovering a country shows a whole-country readout instead of a city.
const COUNTRY_ZOOM = 4.2;
const DEFAULT_LAYERS = {
    countries: true,
    diplomacy: false,
    states: false,
    defense: false,
    radar: false,
    pop: false,
    backdrop: true,
};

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

    // null, or one of the six drawers the dock opens: "production" | "battle" |
    // "diplomacy" | "nation" | "goals" | "log".
    const [panel, setPanel] = useState(null);
    const [placing, setPlacing] = useState(null);
    const [moving, setMoving] = useState(null);
    // Naval "follow" arming: the id of the ship awaiting a guide-ship pick (the next
    // friendly-ship click assigns it to that ship's formation).
    const [following, setFollowing] = useState(null);
    const [selUnit, setSelUnit] = useState(null);
    const [selCity, setSelCity] = useState(null);
    const [attackMode, setAttackMode] = useState(false);
    const [hoveredGid, setHoveredGid] = useState(null);
    const [layers, setLayers] = useState(DEFAULT_LAYERS);
    const [mapReady, setMapReady] = useState(0);
    const [explosions, setExplosions] = useState([]);
    // Amphibious landing: the transport id whose cargo the next map click lands.
    const [disembarkId, setDisembarkId] = useState(null);
    // What the cursor is over is state, but its x/y is a ref, so moving the mouse doesn't
    // re-render GameView. The readout picks up the new position on the next sim render.
    const [hover, setHover] = useState(null);
    const hoverPosRef = useRef({x: 0, y: 0});
    const [pins, setPins] = useState([]);
    // In-game controls reference (toggled with ? / F1, or the corner button).
    const [helpOpen, setHelpOpen] = useState(false);
    // In-game scoreboard (Tab): every active power, their commander, and stats.
    const [playerListOpen, setPlayerListOpen] = useState(false);
    // The slot whose CountryInfoPopup is open, or null. A flag click or a right-click on a
    // country opens it.
    const [countryPopupSlot, setCountryPopupSlot] = useState(null);
    const [err, setErr] = useState(null);
    // Hides the map until it is fully drawn and centered on the capital. useMapBoot also
    // lifts it on a timer in case loading never finishes.
    const [booting, setBooting] = useState(true);
    // Once eliminated, the player may choose to stay and watch the war play out.
    // Spectating drops every command surface but keeps the map, chat, and scoreboard.
    const [spectating, setSpectating] = useState(false);
    const bootMap = useMapBoot({w, mySlot, mapRef, setMapReady, setBooting});
    const handleMap = (m) => {
        padToPanels(m);
        bootMap(m);
    };
    useWindowEvent("resize", () => mapRef.current && padToPanels(mapRef.current));

    // Online, the player can lose every city while others play on (stepVictory in
    // WorldTickPhases.js). `hudHidden` hides the HUD then, and when the match ends.
    const eliminated = !!net && !w.over && !!myNation && myNation.alive === false;
    const hudHidden = w.over || eliminated;

    // On elimination, tear down every in-flight command interaction so no ghost
    // ring, move prompt, or open panel outlives the nation it belonged to.
    useEffect(() => {
        if (!eliminated) return;
        setPanel(null);
        setPlacing(null);
        setMoving(null);
        setSelUnit(null);
        setSelCity(null);
        setDisembarkId(null);
        setAttackMode(false);
    }, [eliminated]);

    // Panel positions, sizes and visibility, saved on this machine only. It never changes
    // the game itself.
    const {layout: hud, update: setHud, resetPanel: resetHudPanel, resetAll: resetHudAll} = useHUDLayout();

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

    // useCallback keeps these stable for memoized children. The world is changed in place,
    // so each call still reads current relations and names.
    const relation = useCallback(
        (slot) => {
            const r = myNation?.relations[slot];
            return r === "war" ? "war" : r === "ally" ? "ally" : "peace";
        },
        [myNation],
    );
    // Tactical allegiance color for anything drawn on the map: you = blue,
    // hostile (at war) = red, allied = pale blue, everyone else = slate.
    const teamColor = useCallback(
        (slot) =>
            slot === mySlot
                ? SOLID.mine
                : relation(slot) === "war"
                  ? SOLID.war
                  : relation(slot) === "ally"
                    ? SOLID.ally
                    : SOLID.peace,
        [mySlot, relation],
    );
    // A transport is white while it carries leaders and slate when empty, so the player
    // can see which planes move command.
    const unitColor = useCallback(
        (u) => {
            if (u.slot !== mySlot) return teamColor(u.slot);
            if (u.mission?.role === "leadershipFerry") return u.mission.cargo > 0 ? "#ffffff" : SOLID.peace;
            return teamColor(u.slot);
        },
        [mySlot, teamColor],
    );
    const nationName = useCallback((slot) => w.nations.find((n) => n.slot === slot)?.name || `Nation ${slot}`, [w]);
    const labelOf = useCallback((type, slot) => unitLabel(type, w.nations.find((n) => n.slot === slot)?.iso), [w]);
    const armOf = useCallback((type, slot) => armamentOf(type, w.nations.find((n) => n.slot === slot)?.iso), [w]);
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
    // Turns the radar layer on while a radar unit is placed or moved, then sets it back.
    // The old value is saved only when placement starts, so a toggle midway can't undo it.
    const savedRadarRef = useRef(null);
    useEffect(() => {
        const type = placing || (moving && w.units.find((u) => u.id === moving)?.type);
        const emits = !!type && radarRangeOf(type) > 0;
        if (emits && savedRadarRef.current === null) {
            savedRadarRef.current = layers.radar;
            if (!layers.radar) setLayers((L) => ({...L, radar: true}));
        } else if (!emits && savedRadarRef.current !== null) {
            const prev = savedRadarRef.current;
            savedRadarRef.current = null;
            setLayers((L) => (L.radar === prev ? L : {...L, radar: prev}));
        }
        // w.units is left out of the deps so this doesn't run on every sim tick.
    }, [placing, moving]); // eslint-disable-line react-hooks/exhaustive-deps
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

    // In single-player, a war popup pauses the game until closed, unless it was already
    // paused. Online matches never pause.
    const hasWarPopup = (w.warPopups?.length ?? 0) > 0;
    // A war declared on the player shows the same popup (useWarAlerts) and also pauses
    // single-player.
    const {alerts: warAlerts, dismiss: dismissWarAlert} = useWarAlerts({w, mySlot});
    const warAlert = warAlerts[0];
    // Online alliance offers go to everyone in pendingAlliance, since the match host can't
    // message one player. Each client shows only the offer meant for it.
    const allyOffer = net ? w.pendingAlliance?.find((o) => o.to === mySlot) : null;
    const allyOfferPop = allyOffer
        ? {id: `ally-offer-${allyOffer.from}`, kind: "ally-offer", foe: allyOffer.from}
        : null;
    const pauseForPopup = hasWarPopup || warAlerts.length > 0;
    const warAutoPaused = useRef(false);
    useEffect(() => {
        if (net) return; // online: never pause
        if (pauseForPopup && !w.paused) {
            warAutoPaused.current = true;
            api.pause();
        } else if (!pauseForPopup && warAutoPaused.current) {
            warAutoPaused.current = false;
            api.play();
        }
    }, [pauseForPopup, net]); // eslint-disable-line react-hooks/exhaustive-deps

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

    // Active and knocked-out nations for the map tint in useMapVisualEffects. These change
    // during play, so they are rebuilt when a nation's state flips.
    const nationSig = w.nations.reduce((s, n) => `${s}${n.active === false ? 0 : 1}${n.wipedOut ? 1 : 0}`, "");
    const {activeGids, wipedGids} = useMemo(() => {
        const active = new Set(),
            wiped = new Set();
        for (const n of w.nations) {
            const gid = toGid3(n.iso);
            if (!gid) continue;
            if (n.wipedOut) wiped.add(gid);
            else if (n.active !== false) active.add(gid);
        }
        return {activeGids: active, wipedGids: wiped};
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nationSig]);
    // Colors taken provinces. Fully taken countries go into the base tint so they match the
    // conqueror's own land.
    const ownership = useOwnershipLayer(w);
    const {countryByGid} = useMapVisualEffects({
        mapRef,
        layers,
        mapReady,
        labels,
        activeGids,
        wipedGids,
        conquered: ownership.conquered,
        tint: ownership.tint,
        borderLine: ownership.line,
    });

    // Strike lines for the open plan, from the same math as the real orders so they match.
    // Built only while the planning panel is open, and refreshed each tick via w.time.
    const battlePreview = useMemo(
        () => (panel === "battle" && bp.active ? planPreview(w, bp.active, mySlot) : undefined),
        [panel, bp.active, w, w.time, mySlot], // eslint-disable-line react-hooks/exhaustive-deps
    );

    // Memoized map layer data; see useLiveLayers.
    const {
        backdropFC,
        liveFC,
        falloutFC,
        captureFC,
        mySensors,
        visUnits,
        sees,
        lastSeen,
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
    } = useLiveLayers({
        w,
        mySlot,
        backdrop,
        layers,
        selUnit,
        teamColor,
        globe,
        battlePreview,
    });
    const namedCities = useMemo(() => liveFC.features.filter((f) => f.properties.tier === 0), [liveFC]);
    const sideOf = useCallback((u) => sideOfColor(unitColor(u)), [unitColor]);
    const unitGroups = useUnitGroups({
        mapRef,
        mapReady,
        units: visUnits,
        selUnit,
        sideOf,
        liftOf: orbitLiftOf,
        second: Math.floor(w.time),
    });
    const impactFC = useImpactMarks({w, mySlot});
    // The map and the timeline show the same missiles: the player's own and the ones their sensors have seen.
    const seenMissiles = w.projectiles.filter((p) => p.slot === mySlot || p.seenBy?.includes(mySlot));
    const strikes = useStrikes({w, mySlot, projectiles: seenMissiles, sees, lastSeen});
    const strikeName = (g) =>
        !g.target
            ? g.unseen
                ? "Last Known Position"
                : "Open Ground"
            : g.target.name || labelOf(g.target.type, g.target.slot);
    // The timeline's row: one line while the sky is empty, none while the panel is hidden.
    const timeRow = hudHidden || hud.timeline.hidden ? "0px" : strikes.active ? null : "28px";
    const warRef = useRef(null);
    const room = useHUDRoom(warRef, hud, `${panel}|${selUnit}|${selCity}|${hudHidden}|${timeRow}|${!!net}`);
    const history = useEventHistory(w);
    const inset = useWindowInsets();
    const sideOpen = !hudHidden && !!(selUnit || selCity);
    // Diplomacy map filter: recolor every nation by your standing (see useDiplomacyLayer).
    const diplomacy = useDiplomacyLayer(w, mySlot);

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
    const onMapClick = (e) => {
        if (disembarkId) {
            const r = api.disembark(disembarkId, e.lngLat.lng, e.lngLat.lat);
            if (r.error) flash(r.error);
            else {
                setDisembarkId(null);
                flash(`Landed ${r.landed} ashore.`, "info");
            }
            return;
        }
        if (moving) {
            const mu = w.units.find((u) => u.id === moving);
            if (mu && UNITS[mu.type].navalSpeed) {
                // ships: sail to any open-ocean waypoint, no territory limit
                if (onLand(e)) return flash("Ships can't sail onto land.");
                const r = api.setSail(moving, e.lngLat.lng, e.lngLat.lat);
                if (r.error) flash(r.error);
                else {
                    setMoving(null);
                    flash("Under way.", "info");
                }
                return;
            }
            if (mu && UNITS[mu.type].landSpeed) {
                // ground forces: march to any land waypoint, no territory limit
                if (!onLand(e)) return flash("Ground forces can't march into the sea.");
                const r = api.march(moving, e.lngLat.lng, e.lngLat.lat);
                if (r.error) flash(r.error);
                else {
                    setMoving(null);
                    flash("On the march.", "info");
                }
                return;
            }
            const bad = mu?.type && placeError(mu.type, e);
            if (bad) return flash(bad);
            const r = api.move(moving, e.lngLat.lng, e.lngLat.lat, true);
            if (r.error) flash(r.error);
            else setMoving(null);
            return;
        }
        if (placing) {
            const bad = placeError(placing, e);
            if (bad) return flash(bad);
            const r = api.buyPlace(placing, e.lngLat.lng, e.lngLat.lat, true);
            if (r.error) {
                flash(r.error);
                return;
            } // keep placing on a bad spot so they can retry
            flash(`${labelOf(placing, mySlot)} added to the production queue.`, "info");
            if (!e.originalEvent?.shiftKey) setPlacing(null); // close after one unless Shift is held to place more
            return;
        }
        const feat = cityFeatAt(e);
        if (feat) return onCityClick(feat.properties.id);
        // A follow order needs a ship target, not empty water — clear the arming.
        if (following) {
            setFollowing(null);
            flash("Follow cancelled. Click one of your ships.", "info");
            return;
        }
        setSelUnit(null);
        setSelCity(null);
        setAttackMode(false);
        setMenu(null);
    };
    // Finds the clicked city here, not with interactiveLayerIds, which would run a hit test
    // on every pointer move during a pan.
    const cityFeatAt = (e) => mapRef.current?.queryRenderedFeatures?.(e.point, {layers: CITY_LAYERS})?.[0];
    const onCityClick = (id) => {
        const c = w.cities.find((x) => x.id === id);
        if (!c) return;
        // Neutral countries are passive scenery — not interactable (no select, target, or capture).
        if (!isActive(w, c.slot)) return;
        if (attackMode && selUnit && c.slot !== mySlot) {
            const r = api.commandAttack(selUnit, c.id);
            if (r.error) flash(r.error);
            else setAttackMode(false);
            return;
        }
        setSelCity(id);
        setSelUnit(null);
    };
    const onCtx = (e) => {
        if (e.originalEvent?.target?.closest?.(".db-unit")) return; // unit markers run their own menu
        // Right-click cancels any active targeting mode (place / move / attack / land) first.
        if (disembarkId) {
            setDisembarkId(null);
            return;
        }
        if (placing) {
            setPlacing(null);
            return;
        }
        if (moving) {
            setMoving(null);
            return;
        }
        if (following) {
            setFollowing(null);
            return;
        }
        if (attackMode) {
            setAttackMode(false);
            return;
        }
        const feat = cityFeatAt(e);
        if (feat) return openCityMenu(feat.properties.id, e.originalEvent);
        // Zoomed out enough that the whole-country plaque is up: right-clicking
        // the country opens its dossier (declare war / manage alliance / etc.).
        if (hover?.kind === "country") {
            const country = w.nations.find((n) => toGid3(n.iso) === hover.gid);
            if (country) {
                setCountryPopupSlot(country.slot);
                return;
            }
        }
        // Selected friendly ship + right-click on open water = sail there directly.
        const sel = w.units.find((u) => u.id === selUnit);
        if (sel && sel.slot === mySlot && UNITS[sel.type].navalSpeed && !onLand(e)) {
            const r = api.setSail(sel.id, e.lngLat.lng, e.lngLat.lat);
            if (r.error) flash(r.error);
            else flash("Under way.", "info");
            return;
        }
        // Selected friendly ground unit + right-click on land = march there directly.
        if (sel && sel.slot === mySlot && UNITS[sel.type].landSpeed && onLand(e)) {
            const r = api.march(sel.id, e.lngLat.lng, e.lngLat.lat);
            if (r.error) flash(r.error);
            else flash("On the march.", "info");
            return;
        }
        setMenu(null);
    };
    const goPin = (p) => mapRef.current?.flyTo?.({center: [p.lng, p.lat], zoom: 4, duration: 800});
    const onUnitClick = (u, ev) => {
        ev?.stopPropagation?.();
        // Follow pick: the armed ship keeps station on the clicked friendly ship.
        if (following) {
            if (u.id === following) return flash("A ship can't follow itself.");
            if (u.slot !== mySlot || !UNITS[u.type].navalSpeed) return flash("Pick one of your ships to follow.");
            const r = api.setFollow(following, u.id);
            if (r.error) flash(r.error);
            else flash(`Keeping station on ${labelOf(u.type, u.slot)}.`, "info");
            setFollowing(null);
            return;
        }
        // Command Attack target pick: the armed unit engages the clicked enemy.
        // The player's own unit is not a target, so the click falls through.
        if (attackMode && selUnit) {
            if (u.slot === mySlot) return;
            const r = api.commandAttack(selUnit, u.id);
            if (r.error) flash(r.error);
            else setAttackMode(false);
            return;
        }
        if (u.slot === mySlot) setSelUnit(u.id);
    };

    // The units on one badge, listed so any of them can be picked. Each row does what a click on that unit does, or
    // with `menus` a right-click; a click on another nation's unit, which alone does nothing, opens its menu.
    const openGroupMenu = (ids, ev, menus) => {
        ev.preventDefault();
        ev.stopPropagation();
        const units = ids.map((id) => visUnits.find((u) => u.id === id)).filter(Boolean);
        const at = {clientX: ev.clientX, clientY: ev.clientY, preventDefault() {}, stopPropagation() {}};
        const pick = (u) => {
            if (!menus && (u.slot === mySlot || attackMode || following)) onUnitClick(u, at);
            // The list closes itself after a pick, so the unit's own menu opens on the next frame.
            else requestAnimationFrame(() => openUnitMenu(u, at));
        };
        const first = units[0];
        const lngs = units.map((u) => unwrapLng(u.lng, first.lng));
        const lats = units.map((u) => u.lat);
        const box = [
            [Math.min(...lngs), Math.min(...lats)],
            [Math.max(...lngs), Math.max(...lats)],
        ];
        setMenu({
            x: ev.clientX,
            y: ev.clientY,
            title: `${units.length} Units`,
            items: [
                {
                    label: "Zoom In",
                    disabled: mapRef.current.getZoom() > WORLD_ZOOM.max - 0.05,
                    onClick: () => mapRef.current.fitBounds(box, {padding: 90, maxZoom: WORLD_ZOOM.max, duration: 700}),
                },
                {sep: true},
                ...units.map((u) => ({
                    label: labelOf(u.type, u.slot),
                    sub: u.slot === mySlot ? null : nationName(u.slot),
                    onClick: () => pick(u),
                })),
            ],
        });
    };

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
                    impactFC={impactFC}
                    liveFC={liveFC}
                    mySlot={mySlot}
                    teamColor={teamColor}
                    planArcsFC={planArcsFC}
                    planTargetsFC={planTargetsFC}
                    planAttackersFC={planAttackersFC}
                    planColor={bp.active?.color}
                    globe={globe}
                />
                <UnitRoom room={unitGroups.room} />
                <PlacementGhost ref={ghostRef} placing={placing} moving={moving} w={w} globe={globe} />
                <MapMarkers
                    selectedCity={selectedCity}
                    w={w}
                    mySlot={mySlot}
                    teamColor={teamColor}
                    visUnits={visUnits}
                    groups={unitGroups}
                    unitHeading={unitHeading}
                    unitColor={unitColor}
                    labelOf={labelOf}
                    nationName={nationName}
                    selUnit={selUnit}
                    onUnitClick={onUnitClick}
                    openUnitMenu={openUnitMenu}
                    openGroupMenu={openGroupMenu}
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
                projectiles={seenMissiles}
                aimedAtMe={strikes.aimedAt}
                interceptors={w.interceptors.filter(
                    (it) => it.slot === mySlot || sensorsCover(mySensors, it.lng, it.lat),
                )}
                aircraft={visUnits.filter((u) => u.baseId && u.hp > 0 && (u.alt || 0) > 0.02)}
                tick={w.time}
            />
            <CountryLabels map={mapRef.current} labels={labels} room={unitGroups.room} cities={namedCities} />

            {/* On desktop the top row is the window's drag handle, so the plain band stands in when the clock is
                hidden or moved. */}
            {DESKTOP && (hud.strip.hidden || hud.strip.dy >= 34) && <TitleBarDrag />}

            <div
                ref={warRef}
                className="db-war"
                style={{...(timeRow && {"--time": timeRow}), "--raise": `${room.raise}px`}}
            >
                {/* The command column: who the player is, the tabs, and the open tab or the overview. */}
                <aside className="db-war-col" aria-label="Command column">
                    <NationSummary world={w} myNation={myNation} mySlot={mySlot} compact={!hudHidden && !!panel} />
                    {!hudHidden && (
                        <Dock panel={panel} keys={keys} onPanel={(id) => setPanel((p) => (p === id ? null : id))} />
                    )}
                    {!hudHidden && panel ? (
                        <Drawer key={panel} label={DRAWER_LABEL[panel]}>
                            {panel === "production" && (
                                <ProductionPanel
                                    world={w}
                                    api={api}
                                    mySlot={mySlot}
                                    placing={placing}
                                    setPlacing={(t) => {
                                        setPlacing(t);
                                        setMoving(null);
                                        setSelUnit(null);
                                    }}
                                    onClose={() => setPanel(null)}
                                />
                            )}
                            {panel === "battle" && (
                                <BattlePlanPanel world={w} mySlot={mySlot} bp={bp} onClose={() => setPanel(null)} />
                            )}
                            {panel === "diplomacy" && (
                                <DiplomacyPanel
                                    world={w}
                                    api={api}
                                    mySlot={mySlot}
                                    online={!!net}
                                    players={net?.players}
                                    onClose={() => setPanel(null)}
                                />
                            )}
                            {panel === "nation" && (
                                <NationPanel
                                    world={w}
                                    mySlot={mySlot}
                                    myNation={myNation}
                                    onFocus={goPin}
                                    onClose={() => setPanel(null)}
                                />
                            )}
                            {panel === "goals" && (
                                <GoalsPanel
                                    world={w}
                                    api={api}
                                    mySlot={mySlot}
                                    flash={flash}
                                    onClose={() => setPanel(null)}
                                />
                            )}
                            {panel === "log" && (
                                <LogPanel
                                    world={w}
                                    events={history}
                                    mySlot={mySlot}
                                    onFocus={goPin}
                                    onClose={() => setPanel(null)}
                                />
                            )}
                        </Drawer>
                    ) : (
                        <>
                            {!hudHidden && (
                                <AdjustablePanel
                                    id="tracker"
                                    panel={hud.tracker}
                                    fit={room.fits.tracker}
                                    onChange={(p) => setHud("tracker", p)}
                                    onReset={() => resetHudPanel("tracker")}
                                    label="Objective Tracker"
                                    origin="top left"
                                    resizeDir={{x: 1, y: 1}}
                                    className="relative flex-none"
                                    tabAlign="right"
                                >
                                    <ObjectiveTracker world={w} mySlot={mySlot} onOpenGoals={() => setPanel("goals")} />
                                </AdjustablePanel>
                            )}
                            <AdjustablePanel
                                id="log"
                                panel={hud.log}
                                fit={room.fits.log}
                                onChange={(p) => setHud("log", p)}
                                onReset={() => resetHudPanel("log")}
                                label="Event Log"
                                origin="bottom left"
                                resizeDir={{x: 1, y: -1}}
                                className="relative flex-1 min-h-0"
                                contentClass="h-full"
                                tabAlign="right"
                            >
                                <EventLog world={w} events={history} mySlot={mySlot} onFocus={goPin} />
                            </AdjustablePanel>
                            <PinnedBar
                                pins={pins}
                                onGo={goPin}
                                onRemove={(key) => setPins((p) => p.filter((x) => x.key !== key))}
                            />
                        </>
                    )}
                </aside>

                {/* The top row: the clock, what the map shows, and the menus. The menus stay when the rest is
                    hidden or moved. */}
                <div className="db-war-top" style={inset.right ? {paddingRight: inset.right} : undefined}>
                    <AdjustablePanel
                        id="strip"
                        panel={hud.strip}
                        fit={room.fits.strip}
                        onChange={(p) => setHud("strip", p)}
                        onReset={() => resetHudPanel("strip")}
                        label="Clock & Speed"
                        origin="top left"
                        resizeDir={{x: 1, y: 1}}
                        className="relative flex-1 min-w-0"
                        tabAlign="left"
                    >
                        <StatusStrip world={w} api={api} keys={keys} online={!!net} meBadge={meBadge} />
                    </AdjustablePanel>
                    <AdjustablePanel
                        id="layers"
                        panel={hud.layers}
                        fit={room.fits.layers}
                        onChange={(p) => setHud("layers", p)}
                        onReset={() => resetHudPanel("layers")}
                        label="Layer Toggles"
                        origin="top right"
                        resizeDir={{x: -1, y: 1}}
                        className="relative flex-none"
                        tabAlign="right"
                    >
                        <LayerToggles layers={layers} onToggle={toggleLayer} globe={globe} onGlobe={onToggleGlobe} />
                    </AdjustablePanel>
                    <HUDLayoutMenu
                        layout={hud}
                        onToggle={setHud}
                        onResetAll={resetHudAll}
                        panels={net ? HUD_PANELS : HUD_PANELS.filter((p) => !p.online)}
                    />
                    <button
                        type="button"
                        className="flex flex-col items-center justify-center gap-[4px] w-[50px] h-[var(--top)] border-l border-b border-line bg-panel font-cond text-[12px] font-medium leading-none text-dim pointer-events-auto transition-colors duration-[var(--dur-fast)] ease-out-db hover:text-text focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]"
                        onClick={() => onPause?.()}
                        aria-label="Open the pause menu"
                    >
                        <Icon name="gear" size={17} />
                        Menu
                    </button>
                </div>

                {/* Alerts, the targeting prompt and the last rejection, docked under the top row. */}
                <div className={cn("db-war-alerts", !sideOpen && "wide")}>
                    {!hudHidden && (
                        <AlertStack
                            world={w}
                            api={api}
                            mySlot={mySlot}
                            onOpenPanel={setPanel}
                            onOpenCountry={setCountryPopupSlot}
                            flash={flash}
                        />
                    )}
                    {eliminated && spectating && (
                        <div className={PROMPT} role="status" aria-live="polite">
                            <span className="text-dim">Spectating</span>
                            <button className={miniButton()} onClick={onLeave}>
                                Leave
                            </button>
                        </div>
                    )}
                    {moving && (
                        <div className={PROMPT} role="status" aria-live="polite">
                            {UNITS[movingUnit?.type]?.navalSpeed
                                ? "Set sail: click an open-ocean destination."
                                : UNITS[movingUnit?.type]?.landSpeed
                                  ? "March: click a land destination."
                                  : isSea(movingUnit?.type)
                                    ? "Relocating: click in your coastal waters."
                                    : "Relocating: click inside your territory, on land."}
                            <button className={miniButton()} onClick={() => setMoving(null)}>
                                Cancel
                            </button>
                        </div>
                    )}
                    {following && (
                        <div className={PROMPT} role="status" aria-live="polite">
                            Follow: click one of your ships to keep station on.
                            <button className={miniButton()} onClick={() => setFollowing(null)}>
                                Cancel
                            </button>
                        </div>
                    )}
                    {disembarkId && (
                        <div className={PROMPT} role="status" aria-live="polite">
                            Landing: click a coastal point inside your territory.
                            <button className={miniButton()} onClick={() => setDisembarkId(null)}>
                                Cancel
                            </button>
                        </div>
                    )}
                    {err && (
                        <div
                            className={cn(
                                "px-4 py-[11px] bg-panel border-b border-l-[3px] text-text text-[13px] motion-safe:animate-[dbRowIn_160ms_var(--ease-out)]",
                                err.kind === "err" ? "border-b-line border-l-danger" : "border-b-line border-l-accent",
                            )}
                            role="alert"
                            aria-live={err.kind === "err" ? "assertive" : "polite"}
                        >
                            {err.msg}
                        </div>
                    )}
                </div>

                {/* The right column holds only the selected thing and, online, the chat. The chat stays after the war
                    ends so players can still talk on the outcome screen. */}
                <div className="db-war-side">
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
                    {!selectedUnit && selectedCity && !hudHidden && (
                        <CityPanel
                            city={selectedCity}
                            w={w}
                            mySlot={mySlot}
                            ownerName={nationName(selectedCity.slot)}
                            color={teamColor(selectedCity.slot)}
                            strikes={strikes}
                            onClose={() => setSelCity(null)}
                        />
                    )}
                    {net && (
                        <AdjustablePanel
                            id="comms"
                            panel={hud.comms}
                            fit={room.fits.comms}
                            onChange={(p) => setHud("comms", p)}
                            onReset={() => resetHudPanel("comms")}
                            label="Comms"
                            origin="bottom right"
                            resizeDir={{x: -1, y: -1}}
                            className="relative flex-none mt-auto self-end mr-3 mb-3"
                            tabAlign="right"
                        >
                            <ChatBox net={net} mySlot={mySlot} overlayOpen={overlayOpen} />
                        </AdjustablePanel>
                    )}
                </div>

                {!hudHidden && (
                    <AdjustablePanel
                        id="timeline"
                        panel={hud.timeline}
                        fit={room.fits.timeline}
                        onChange={(p) => setHud("timeline", p)}
                        onReset={() => resetHudPanel("timeline")}
                        label="Threat Timeline"
                        origin="bottom center"
                        resizeDir={{x: 0, y: -1}}
                        edgeSnap={false}
                        className="db-war-time relative"
                        tabAlign="right"
                    >
                        <ThreatTimeline
                            inbound={strikes.inbound}
                            outbound={strikes.outbound}
                            quiet={!strikes.active}
                            nameOf={strikeName}
                            onFocus={goPin}
                        />
                    </AdjustablePanel>
                )}
                {!hudHidden && (
                    <AdjustablePanel
                        id="deck"
                        panel={hud.deck}
                        fit={room.fits.deck}
                        onChange={(p) => setHud("deck", p)}
                        onReset={() => resetHudPanel("deck")}
                        label="Command Deck"
                        origin="bottom center"
                        resizeDir={{x: 0, y: -1}}
                        edgeSnap={false}
                        className="db-war-deck relative"
                        tabAlign="right"
                    >
                        <CommandDeck
                            world={w}
                            mySlot={mySlot}
                            myNation={myNation}
                            placing={placing}
                            onPlace={armPlacing}
                        />
                    </AdjustablePanel>
                )}
            </div>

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

            {!w.over && !net && hasWarPopup && <WarOutcomeModal world={w} api={api} />}
            {!w.over && net && allyOfferPop && <WarOutcomeModal world={w} api={api} pop={allyOfferPop} />}
            {/* War-declaration heads-up, behind any offer/outcome modal so only one shows. */}
            {!w.over && warAlert && !((!net && hasWarPopup) || (net && allyOfferPop)) && (
                <WarOutcomeModal world={w} api={api} pop={warAlert} onDismiss={() => dismissWarAlert(warAlert.id)} />
            )}
            {/* Knocked out while the war goes on: choose to spectate without the HUD or
                leave to the menu. */}
            {eliminated && !spectating && (
                <div
                    className={overlay({placement: "center"})}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="db-eliminated-title"
                >
                    <div className={cn(card({size: "wide"}), "motion-safe:animate-[dbPop_240ms_var(--ease-out)]")}>
                        <div
                            id="db-eliminated-title"
                            className="text-[34px] font-semibold tracking-tight text-center mb-3 text-danger"
                        >
                            Eliminated
                        </div>
                        <p className={sub()}>
                            {myNation?.name || "Your nation"} has fallen. The war goes on without you.
                        </p>
                        <div className="flex gap-2">
                            <button className={cn(button(), "flex-1")} onClick={() => setSpectating(true)}>
                                Spectate
                            </button>
                            <button className={cn(button({variant: "primary"}), "flex-1")} onClick={onLeave}>
                                Leave
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {w.over && (
                <div
                    className={overlay({placement: "center"})}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="db-outcome-title"
                >
                    <div className={cn(card({size: "wide"}), "motion-safe:animate-[dbPop_240ms_var(--ease-out)]")}>
                        <div
                            id="db-outcome-title"
                            className={cn(
                                "text-[34px] font-semibold tracking-tight text-center mb-3",
                                w.winnerSlot === mySlot
                                    ? "text-good"
                                    : w.winnerSlot === null
                                      ? "text-dim"
                                      : "text-danger",
                            )}
                        >
                            {w.winnerSlot === mySlot ? "Victory" : w.winnerSlot === null ? "Annihilation" : "Defeated"}
                        </div>
                        <p className={sub()}>
                            {w.winnerSlot === mySlot ? "You are the last power standing." : "The war is over."}
                        </p>
                        <button className={cn(button({variant: "primary"}), "w-full")} onClick={onPause}>
                            Menu
                        </button>
                    </div>
                </div>
            )}
            {/* After the outcome modal, so holding Tab still shows the scoreboard at match end. */}
            {playerListOpen && (
                <PlayerListOverlay
                    world={w}
                    mySlot={mySlot}
                    players={net?.players}
                    onOpenCountry={setCountryPopupSlot}
                    onClose={() => setPlayerListOpen(false)}
                />
            )}
            {countryPopupSlot != null && (
                <CountryInfoPopup
                    world={w}
                    api={api}
                    mySlot={mySlot}
                    online={!!net}
                    targetSlot={countryPopupSlot}
                    players={net?.players}
                    onClose={() => setCountryPopupSlot(null)}
                />
            )}

            <div
                className={cn(
                    "absolute inset-0 z-60 grid place-items-center bg-bg transition-opacity duration-[520ms] ease-out-db",
                    !booting && "opacity-0 pointer-events-none",
                )}
                aria-hidden={!booting}
            >
                <div className="text-center motion-safe:animate-[dbRowIn_500ms_var(--ease-out)_both]">
                    {/* flag-icons sizes the flag from the font size and overrides width
                        classes, so the wrapper's font size sets it. */}
                    {myNation?.iso && (
                        <span className="flex justify-center text-[40px]">
                            <Flag iso={myNation.iso} />
                        </span>
                    )}
                    <div className="mt-4 text-[24px] font-semibold tracking-tight text-text">
                        {myNation?.name || "Command"}
                    </div>
                    <div className="mt-1.5 text-[12px] text-dim">Establishing theater command</div>
                    <div className="db-boot-bar w-[190px] h-0.5 mt-[22px] mx-auto bg-line overflow-hidden">
                        <i />
                    </div>
                </div>
            </div>
        </>
    );
}
