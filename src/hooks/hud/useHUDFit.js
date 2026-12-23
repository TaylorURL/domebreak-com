// Keeps every HUD panel on the screen and off every other one, however it was moved or resized. It runs before the
// browser paints, so a panel dropped on another lands beside it. The panel the player just touched gives way; one just
// reset takes its place back and the others give way to it.
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from "react";
import {HUD_SCALE_MIN} from "../../services/hud/HUDLayoutService.js";
import {joinBoxes, nearestFit} from "../../utils/hud/PanelFitUtility.js";

// Who keeps their place first when nobody touched anything, as when the window shrinks.
const ORDER = ["strip", "layers", "deck", "log", "tracker", "comms"];
const SHRINK = 0.97;
// px a growing panel may shift to make room for itself.
const NUDGE = 40;
// Enough rounds to shrink a panel from its largest to its smallest and find it a spot.
const MAX_ROUNDS = 40;

// What the panel really covers. A click-through one is an empty strip with things in it, so those are measured.
function boxesOf(el) {
    const parts = el.hasAttribute("data-hud-loose")
        ? [...el.querySelectorAll(".pointer-events-auto")].filter((part) => !part.closest("[data-hud-tools]"))
        : [el];
    const boxes = parts.map((part) => part.getBoundingClientRect()).filter((r) => r.width && r.height);
    return joinBoxes(boxes.map(({left, top, width, height}) => ({left, top, width, height})));
}

export function useHUDFit({layout, update, resetPanel, resetAll, watched}) {
    const touched = useRef({id: null, first: false});
    const rounds = useRef(0);
    const [size, setSize] = useState(0);
    const shownPanels = `${watched}${ORDER.filter((id) => !layout[id].hidden)}`;

    useEffect(() => {
        const changed = () => {
            touched.current = {id: null, first: false};
            rounds.current = 0;
            setSize((n) => n + 1);
        };
        window.addEventListener("resize", changed);
        // A panel that grows, such as a longer log, can meet its neighbor.
        const watch = new ResizeObserver(changed);
        for (const el of document.querySelectorAll("[data-hud-panel]")) watch.observe(el);
        return () => {
            window.removeEventListener("resize", changed);
            watch.disconnect();
        };
    }, [shownPanels]);

    useLayoutEffect(() => {
        if (rounds.current >= MAX_ROUNDS) return;
        const found = new Map(
            [...document.querySelectorAll("[data-hud-panel]")].map((el) => [el.getAttribute("data-hud-panel"), el]),
        );
        const {id: last, first, grown} = touched.current;
        const order = ORDER.filter((id) => id !== last);
        if (last) order.splice(first ? 0 : order.length, 0, last);
        const taken = [...document.querySelectorAll("[data-hud-fixed]")].map((el) => el.getBoundingClientRect());
        const screen = {width: window.innerWidth, height: window.innerHeight};
        for (const id of order) {
            const el = found.get(id);
            if (!el) continue;
            const parts = boxesOf(el);
            if (!parts.length) continue;
            const move = nearestFit(parts, taken, screen, id === "strip");
            const panel = layout[id];
            // A panel that was made larger stays where it is and stops growing at the first thing it meets.
            const pushed = grown && id === last && panel.scale > 1 && Math.abs(move?.[0]) + Math.abs(move?.[1]) > NUDGE;
            if (!move || pushed) {
                // Nowhere is big enough: smaller, then back where it docks. One round changes one panel's size, since the
                // rest depend on it.
                const mover = last && id !== last ? layout[last] : null;
                if (mover && (mover.dx || mover.dy)) {
                    // The move just made leaves this one no room, so that move is undone.
                    rounds.current++;
                    update(last, {dx: 0, dy: 0});
                    return;
                }
                const smaller = panel.scale > HUD_SCALE_MIN;
                if (smaller || panel.dx || panel.dy) {
                    rounds.current++;
                    update(id, smaller ? {scale: panel.scale * SHRINK} : {dx: 0, dy: 0});
                    return;
                }
                taken.push(...parts);
                continue;
            }
            // The strip spans the screen, so it never sits to one side.
            const [dx, dy] = id === "strip" ? [-panel.dx, move[1]] : move;
            if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
                rounds.current++;
                update(id, {dx: panel.dx + dx, dy: panel.dy + dy});
            }
            taken.push(...parts.map((b) => ({...b, left: b.left + dx, top: b.top + dy})));
        }
    }, [layout, size, update]);

    const touch = (id, first, grown) => {
        touched.current = {id, first, grown};
        rounds.current = 0;
    };
    return {
        change: useCallback(
            (id, patch) => {
                touch(id, false, !!patch.scale);
                update(id, patch);
            },
            [update],
        ),
        reset: useCallback(
            (id) => {
                touch(id, true);
                resetPanel(id);
            },
            [resetPanel],
        ),
        resetAll: useCallback(() => {
            touch(null, false);
            resetAll();
        }, [resetAll]),
    };
}
