// Measures the HUD and works out where each panel sits (settlePanels), again whenever anything in it changes size:
// the timeline folding, an alert arriving, a drawer opening, the window resizing.
import {useLayoutEffect, useState} from "react";
import {settlePanels} from "../../utils/hud/HUDRoomUtility.js";

// The least height the column keeps under its tabs when a bar is moved up.
const COLUMN_KEEP = 180;
const ORIGIN = {top: 0, left: 0, center: 0.5, bottom: 1, right: 1};

// Where an element is docked. Offsets ignore transforms, so this holds while a panel is moved or scaled.
function dockedBox(el, root) {
    let x = 0;
    let y = 0;
    for (let n = el; n && n !== root; n = n.offsetParent) {
        x += n.offsetLeft;
        y += n.offsetTop;
    }
    return {x, y, w: el.offsetWidth, h: el.offsetHeight};
}

function measure(root, layout) {
    const box = (el) => dockedBox(el, root);
    const column = root.querySelector(".db-war-col");
    const isPanel = (el) => !!el.dataset.hudPanel;
    const panels = [...root.querySelectorAll("[data-hud-panel]")].map((el) => {
        const [vertical, horizontal] = el.dataset.hudOrigin.split(" ");
        return {
            id: el.dataset.hudPanel,
            bar: el.dataset.hudBar === "true",
            column: column.contains(el),
            home: box(el),
            origin: [ORIGIN[horizontal], ORIGIN[vertical]],
            wish: layout[el.dataset.hudPanel],
        };
    });
    const tabs = box(column.querySelector("nav") || column.firstElementChild);
    const columnBox = box(column);
    const fixed = [
        ...[...root.querySelector(".db-war-top").children].filter((el) => !isPanel(el)).map(box),
        box(root.querySelector(".db-war-alerts")),
    ];
    const side = root.querySelector(".db-war-side");
    if ([...side.children].some((el) => !isPanel(el))) fixed.push(box(side));
    return settlePanels({
        panels,
        column: columnBox,
        columnHead: {...columnBox, h: tabs.y + tabs.h - columnBox.y},
        fixed,
        view: {w: root.clientWidth, h: root.clientHeight},
        barTop: tabs.y + tabs.h + COLUMN_KEEP,
    });
}

// `shape` names what is on screen (the open drawer, the selected thing), so its parts are watched afresh when it
// changes.
export function useHUDRoom(rootRef, layout, shape) {
    const [room, setRoom] = useState({fits: {}, raise: 0});
    useLayoutEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        const settle = () => {
            const next = measure(root, layout);
            setRoom((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
        };
        // An observer reports once on starting, before the next paint, so this also does the first pass.
        const watcher = new ResizeObserver(settle);
        watcher.observe(root);
        for (const el of root.querySelectorAll("[data-hud-panel], .db-war-alerts, .db-war-side, .db-war-col > *"))
            watcher.observe(el);
        return () => watcher.disconnect();
    }, [rootRef, layout, shape]);
    return room;
}
