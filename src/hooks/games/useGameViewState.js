// The match screen's own state: open panels, what the next click does, selection, hover and pins.
// None of it belongs to the world, so it is never saved or sent to other players.
import {useEffect, useRef, useState} from "react";
import {useMapBoot} from "../maps/useMapBoot.js";

const DEFAULT_LAYERS = {
    countries: true,
    diplomacy: false,
    states: false,
    defense: false,
    radar: false,
    pop: false,
    backdrop: true,
};

export function useGameViewState({w, net, mySlot, myNation, mapRef}) {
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
    const handleMap = useMapBoot({w, mySlot, mapRef, setMapReady, setBooting});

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

    return {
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
        hoveredGid,
        setHoveredGid,
        layers,
        setLayers,
        mapReady,
        explosions,
        setExplosions,
        disembarkId,
        setDisembarkId,
        hover,
        setHover,
        hoverPosRef,
        pins,
        setPins,
        helpOpen,
        setHelpOpen,
        playerListOpen,
        setPlayerListOpen,
        countryPopupSlot,
        setCountryPopupSlot,
        err,
        setErr,
        booting,
        spectating,
        setSpectating,
        handleMap,
        eliminated,
        hudHidden,
    };
}
