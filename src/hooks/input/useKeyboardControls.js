// GameView's global hotkeys: Escape, dock drawers, controls help, hotbar, speed and zoom.
// WASD panning lives in usePanControls because it keeps its own state.
import {isTyping, keyToken} from "../../utils/keybindings/KeybindingUtility.js";
import {GAME_SPEEDS} from "../../constants/games/GameConstants.js";
import {clamp} from "../../utils/math/MathUtility.js";
import {useWindowEvent} from "../lifecycle/useWindowEvent.js";

// The six dock items, in dock order. The binding id and the drawer id are the
// same token, so one lookup covers both.
export const DOCK_ACTIONS = ["production", "battle", "diplomacy", "nation", "goals", "log"];

export function useKeyboardControls({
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
    onHotbar,
    overlayOpen,
    w,
    api,
    K,
    setHelpOpen,
    mapRef,
}) {
    useWindowEvent("keydown", (e) => {
        if (e.key !== "Escape") return;
        // Skip a selected unit that has died, so Escape isn't spent clearing something the player can't see.
        const selected =
            (selUnit != null && w.units.some((u) => u.id === selUnit)) ||
            (selCity != null && w.cities.some((c) => c.id === selCity));
        if (menu) setMenu(null);
        else if (disembarkId) setDisembarkId(null);
        else if (moving) setMoving(null);
        else if (following) setFollowing?.(null);
        else if (placing) setPlacing(null);
        else if (attackMode) setAttackMode(false);
        // Escape closes the top thing first: popups, then the selection, then the drawer. With nothing
        // open, it reaches the pause menu.
        else if (countryPopupSlot != null) setCountryPopupSlot?.(null);
        else if (playerListOpen) setPlayerListOpen(false);
        else if (selected) {
            setSelUnit?.(null);
            setSelCity?.(null);
        } else if (panel) setPanel(null);
        else onPause?.();
    });

    // Hold Tab for the scoreboard, even after the player is out. It is off while the country popup is
    // open, so a second modal doesn't open under it.
    useWindowEvent("keydown", (e) => {
        if (overlayOpen || countryPopupSlot != null || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
        if (e.key !== "Tab") return;
        e.preventDefault();
        setPlayerListOpen(true);
    });
    useWindowEvent("keyup", (e) => {
        if (e.key !== "Tab") return;
        e.preventDefault();
        setPlayerListOpen(false);
    });
    // Cmd-Tab sends the Tab keyup to another window, so losing focus also hides the scoreboard.
    useWindowEvent("blur", () => setPlayerListOpen(false));

    // Each dock hotkey opens or closes its drawer. Keys are set in Settings and shown on each dock item.
    useWindowEvent("keydown", (e) => {
        if (
            overlayOpen ||
            playerListOpen ||
            countryPopupSlot != null ||
            w.over ||
            e.metaKey ||
            e.ctrlKey ||
            e.altKey ||
            isTyping(e.target)
        )
            return;
        const code = keyToken(e);
        const target = DOCK_ACTIONS.find((id) => K[id] === code);
        if (!target) return;
        e.preventDefault();
        setPanel((p) => (p === target ? null : target));
    });

    // Controls reference toggle: "?" or F1 opens/closes the command reference.
    // Fixed keys (not rebindable) — the overlay itself lists every binding.
    useWindowEvent("keydown", (e) => {
        if (
            overlayOpen ||
            playerListOpen ||
            countryPopupSlot != null ||
            e.metaKey ||
            e.ctrlKey ||
            e.altKey ||
            isTyping(e.target)
        )
            return;
        if (e.key === "?" || e.key === "F1") {
            e.preventDefault();
            setHelpOpen((v) => !v);
        }
    });

    // Hotbar placement: the fixed 1-8 keys arm the unit sitting in that command-deck
    // slot, the same path clicking the slot or its Build tile takes.
    useWindowEvent("keydown", (e) => {
        if (
            overlayOpen ||
            playerListOpen ||
            countryPopupSlot != null ||
            w.over ||
            e.metaKey ||
            e.ctrlKey ||
            e.altKey ||
            isTyping(e.target)
        )
            return;
        const slot = /^(?:Digit|Numpad)([1-8])$/.exec(keyToken(e));
        if (!slot) return;
        e.preventDefault();
        onHotbar?.(+slot[1] - 1);
    });

    // Speed hotkeys pause or step the game speed; the keys are set in Settings.
    const nearest = () =>
        GAME_SPEEDS.reduce((b, s, i) => (Math.abs(s - w.speed) < Math.abs(GAME_SPEEDS[b] - w.speed) ? i : b), 0);
    const stepTo = (i) => api.setSpeed(GAME_SPEEDS[clamp(i, 0, GAME_SPEEDS.length - 1)]);
    useWindowEvent("keydown", (e) => {
        if (overlayOpen || w.over || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
        const code = keyToken(e);
        if (code === K.pause) {
            e.preventDefault();
            w.paused ? api.play() : api.pause();
        } else if (code === K.speedUp) {
            e.preventDefault();
            stepTo(nearest() + 1);
        } else if (code === K.speedDown) {
            e.preventDefault();
            stepTo(nearest() - 1);
        }
    });

    // Keyboard zoom. WorldMap turns off MapLibre's own +/- zoom so those keys stay free for game speed.
    useWindowEvent("keydown", (e) => {
        if (overlayOpen || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
        const code = keyToken(e);
        const dir = code === K.zoomIn ? 1 : code === K.zoomOut ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        const m = mapRef.current;
        if (m) m.zoomTo(m.getZoom() + dir * 0.6, {duration: 160}); // MapLibre clamps to min/maxZoom
    });
}
