// Keeps every HUD panel on the screen and off every other one, however it was moved or resized. It runs before the
// browser paints, so a panel dropped on another lands beside it. The panel the player just touched gives way; one just
// reset takes its place back and the others give way to it.
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from "react";
import {HUD_SCALE_MIN} from "../../services/hud/HUDLayoutService.js";
import {nearestFit} from "../../utils/hud/PanelFitUtility.js";

// Who keeps their place first when nobody touched anything, as when the window shrinks.
const ORDER = ["strip", "layers", "deck", "log", "tracker", "comms"];
const SHRINK = 0.94;
// Enough rounds to shrink a panel from its largest to its smallest and find it a spot.
const MAX_ROUNDS = 24;

// What the panel really covers. A click-through one is an empty strip with things in it, so those are measured.
function boxOf(el) {
    if (!el.hasAttribute("data-hud-loose")) return el.getBoundingClientRect();
    let box = null;
    for (const part of el.querySelectorAll(".pointer-events-auto")) {
        if (part.closest("[data-hud-tools]")) continue;
        const r = part.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        box = box
            ? {
                  left: Math.min(box.left, r.left),
                  top: Math.min(box.top, r.top),
                  right: Math.max(box.right, r.right),
                  bottom: Math.max(box.bottom, r.bottom),
              }
            : {left: r.left, top: r.top, right: r.right, bottom: r.bottom};
    }
    return box
        ? {left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top}
        : el.getBoundingClientRect();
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
        const {id: last, first} = touched.current;
        const order = ORDER.filter((id) => id !== last);
        if (last) order.splice(first ? 0 : order.length, 0, last);
        const taken = [...document.querySelectorAll("[data-hud-fixed]")].map((el) => el.getBoundingClientRect());
        const screen = {width: window.innerWidth, height: window.innerHeight};
        for (const id of order) {
            const el = found.get(id);
            if (!el) continue;
            const box = boxOf(el);
            if (!box.width || !box.height) continue;
            const spot = nearestFit(box, taken, screen, id === "strip");
            const panel = layout[id];
            if (!spot) {
                rounds.current++;
                if (panel.scale > HUD_SCALE_MIN) update(id, {scale: panel.scale * SHRINK});
                else if (panel.dx || panel.dy) update(id, {dx: 0, dy: 0});
                else taken.push(box);
                if (panel.scale > HUD_SCALE_MIN || panel.dx || panel.dy) return;
                continue;
            }
            const dx = spot.left - box.left;
            const dy = spot.top - box.top;
            if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
                rounds.current++;
                update(id, {dx: panel.dx + dx, dy: panel.dy + dy});
            }
            taken.push({left: spot.left, top: spot.top, width: box.width, height: box.height});
        }
    }, [layout, size, update]);

    const touch = (id, first) => {
        touched.current = {id, first};
        rounds.current = 0;
    };
    return {
        change: useCallback(
            (id, patch) => {
                touch(id, false);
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
