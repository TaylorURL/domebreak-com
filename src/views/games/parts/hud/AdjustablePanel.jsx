import {useCallback, useEffect, useLayoutEffect, useRef, useState} from "react";
import Icon from "../../../../components/icons/Icon.jsx";
import {
    HUD_OPACITY_MAX,
    HUD_OPACITY_MIN,
    HUD_SCALE_MAX,
    HUD_SCALE_MIN,
} from "../../../../services/hud/HUDLayoutService.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {clamp} from "../../../../utils/math/MathUtility.js";
import {EDGE_MARGIN} from "../../../../utils/hud/HUDRoomUtility.js";

// Drag distance (px) that spans the full resize range floor→ceiling.
const RESIZE_SENSITIVITY = 320;
// A panel let go this close to where it docks goes back there.
const DOCK_PULL = 24;
// How long the handle outlives the pointer leaving, so it can be reached across a gap.
const HANDLE_LINGER_MS = 350;
// The height the toolbar needs beside a panel.
const TOOLBAR_ROOM = 44;

// The dx/dy that moves a panel against its nearest screen edge, so panels never float in
// the middle of the map.
function snapToEdge(left, top, w, h, dx, dy, vw, vh) {
    const M = EDGE_MARGIN;
    const right = left + w,
        bottom = top + h;
    const dTop = top - M,
        dBottom = vh - M - bottom,
        dLeft = left - M,
        dRight = vw - M - right;
    const nearest = Math.min(dTop, dBottom, dLeft, dRight);
    if (nearest === dTop) return {dx, dy: dy + (M - top)};
    if (nearest === dBottom) return {dx, dy: dy + (vh - M - bottom)};
    if (nearest === dLeft) return {dx: dx + (M - left), dy};
    return {dx: dx + (vw - M - right), dy};
}

// The top of the highest full-width bar.
function barsTop(vh) {
    const bars = [...document.querySelectorAll('[data-hud-bar="true"]')];
    return Math.min(vh, ...bars.map((el) => el.getBoundingClientRect().top));
}

// How far to shift a panel on one axis to keep it on screen. A panel bigger than the
// screen is pinned to the top or left edge.
function onScreenDelta(near, size, extent) {
    const M = EDGE_MARGIN;
    if (size >= extent - 2 * M) return M - near;
    if (near < M) return M - near;
    if (near + size > extent - M) return extent - M - (near + size);
    return 0;
}

// The toolbar opens on click and stays open, since a hover toolbar closes before the
// pointer reaches it. Set `edgeSnap={false}` for full-width panels: they only move up and down, and only shrink,
// since any move sideways or growth would push an end off the screen. `panel` is the spot the player chose and
// `fit` is where there is room for it (useHUDRoom); a panel is drawn at `fit` except while it is dragged.
export default function AdjustablePanel({
    id,
    panel,
    fit,
    onChange,
    onReset,
    origin = "top left",
    resizeDir = {x: 1, y: 1},
    className,
    contentClass,
    tabAlign = "left",
    clickThrough = false,
    edgeSnap = true,
    label,
    children,
}) {
    const rootRef = useRef(null);
    // The toolbar sits above the panel, below it when there is no room above, and inside it when there is
    // neither, so its controls are always on screen.
    const [seat, setSeat] = useState("above");
    // Holds the value during a drag, so motion is smooth and the save waits for release.
    const [live, setLive] = useState(null);
    // Whether the toolbar is open. Done, an outside click or Escape closes it.
    const [open, setOpen] = useState(false);
    // Purely cosmetic: reveal the small adjust handle while the pointer is over the
    // panel, so it doesn't clutter the map during play but is there when wanted.
    const [hovered, setHovered] = useState(false);
    const lingerRef = useRef(0);
    useEffect(() => () => clearTimeout(lingerRef.current), []);
    const shown = fit || panel;

    const maxScale = edgeSnap ? HUD_SCALE_MAX : 1;

    const placeToolbar = useCallback(() => {
        const r = rootRef.current?.getBoundingClientRect();
        if (!r) return;
        const fits = (room) => room >= TOOLBAR_ROOM;
        setSeat(fits(r.top) ? "above" : fits(window.innerHeight - r.bottom) ? "below" : "inside");
    }, []);
    const reveal = useCallback(() => {
        clearTimeout(lingerRef.current);
        placeToolbar();
        setHovered(true);
    }, [placeToolbar]);
    const conceal = useCallback(() => {
        clearTimeout(lingerRef.current);
        lingerRef.current = setTimeout(() => setHovered(false), HANDLE_LINGER_MS);
    }, []);
    // The toolbar follows the panel when the room around it changes.
    useLayoutEffect(placeToolbar, [placeToolbar, shown.dx, shown.dy, shown.scale]);
    const openToolbar = useCallback(() => setOpen(true), []);

    // A pinned toolbar must always be dismissible, so it never traps the pointer:
    // any pointerdown outside the panel, or Escape, closes it.
    useEffect(() => {
        if (!open) return;
        const onDown = (e) => {
            if (!rootRef.current?.contains(e.target)) setOpen(false);
        };
        const onKey = (e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            setOpen(false);
        };
        window.addEventListener("pointerdown", onDown, true);
        window.addEventListener("keydown", onKey, true);
        return () => {
            window.removeEventListener("pointerdown", onDown, true);
            window.removeEventListener("keydown", onKey, true);
        };
    }, [open]);

    const commit = useCallback(
        (patch) => {
            setLive(null);
            onChange(patch);
        },
        [onChange],
    );

    // Grab-to-move: translate the panel, clamped fully on-screen the whole time,
    // then snapped flush to the nearest edge on release.
    const startMove = useCallback(
        (e) => {
            if (e.button != null && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            const startX = e.clientX,
                startY = e.clientY;
            const baseDx = shown.dx,
                baseDy = shown.dy;
            const rect = rootRef.current.getBoundingClientRect();
            const vw = window.innerWidth,
                vh = window.innerHeight;
            // Below this line are the bars, which no panel is dragged over.
            const floor = edgeSnap ? barsTop(vh) : vh;
            const w = rect.width,
                h = rect.height;
            // The panel's screen edge at a given offset is startEdge + (offset - base);
            // invert onScreenDelta back into an offset so it stays fully in view.
            const clampAxis = (offset, base, startEdge, size, extent) =>
                offset + onScreenDelta(startEdge + (offset - base), size, extent);
            let latest = {dx: baseDx, dy: baseDy};
            const move = (ev) => {
                let dx, dy;
                if (edgeSnap) {
                    dx = clampAxis(baseDx + (ev.clientX - startX), baseDx, rect.left, w, vw);
                    dy = clampAxis(baseDy + (ev.clientY - startY), baseDy, rect.top, h, floor);
                } else {
                    // A full-width panel travels vertically only, flush to the bottom rather than
                    // inset by the edge margin.
                    dx = 0;
                    dy = baseDy + (clamp(rect.top + (ev.clientY - startY), 0, vh - h) - rect.top);
                }
                latest = {dx, dy};
                setLive(latest);
            };
            const up = () => {
                window.removeEventListener("pointermove", move);
                window.removeEventListener("pointerup", up);
                if (Math.hypot(latest.dx, latest.dy) < DOCK_PULL) return commit({dx: 0, dy: 0});
                if (!edgeSnap) return commit(latest);
                const left = rect.left + (latest.dx - baseDx);
                const top = rect.top + (latest.dy - baseDy);
                commit(snapToEdge(left, top, w, h, latest.dx, latest.dy, vw, vh));
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
        },
        [shown.dx, shown.dy, commit, edgeSnap],
    );

    // Grab-to-resize: project pointer travel onto the region's outward axis so
    // dragging away from its anchor grows it, toward it shrinks it.
    const startResize = useCallback(
        (e) => {
            if (e.button != null && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            const startX = e.clientX,
                startY = e.clientY;
            const baseScale = Math.min(shown.scale, maxScale);
            let latest = baseScale;
            const move = (ev) => {
                const proj = (ev.clientX - startX) * resizeDir.x + (ev.clientY - startY) * resizeDir.y;
                latest = clamp(baseScale + proj / RESIZE_SENSITIVITY, HUD_SCALE_MIN, maxScale);
                setLive({scale: latest});
            };
            const up = () => {
                window.removeEventListener("pointermove", move);
                window.removeEventListener("pointerup", up);
                commit({scale: latest});
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
        },
        [shown.scale, maxScale, resizeDir.x, resizeDir.y, commit],
    );

    if (panel.hidden) return null;

    const eff = {...panel, ...fit, ...live};
    if (!edgeSnap) {
        eff.dx = 0;
        eff.scale = Math.min(eff.scale, maxScale);
    }
    const visible = open || !!live;
    // Its handle and toolbar have to stay above whatever panel is next to it.
    const layer = visible ? 20 : hovered ? 19 : null;
    const gripBtn =
        "w-6 h-6 grid place-items-center text-dim transition-[color,background] duration-[var(--dur-fast)] ease-out-db hover:text-accent hover:bg-accent-soft focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]";
    const alignJustify =
        tabAlign === "center" ? "justify-center" : tabAlign === "right" ? "justify-end" : "justify-start";
    // The small offset floats the handle and toolbar just off the panel edge.
    const vertCls = {above: "bottom-full pb-1.5", below: "top-full pt-1.5", inside: "top-0 pt-1.5"}[seat];

    return (
        <div
            ref={rootRef}
            data-hud-panel={id}
            data-hud-bar={!edgeSnap}
            data-hud-origin={origin}
            className={className}
            // pointerover/out bubble up from the children, so hover works even when the
            // wrapper has pointer-events:none.
            onPointerOver={reveal}
            onPointerOut={(e) => {
                if (!(e.relatedTarget instanceof Node) || !rootRef.current?.contains(e.relatedTarget)) conceal();
            }}
            onFocusCapture={reveal}
            onBlurCapture={(e) => {
                if (!(e.relatedTarget instanceof Node) || !rootRef.current?.contains(e.relatedTarget)) conceal();
            }}
            style={{
                transform: `translate(${eff.dx}px, ${eff.dy}px) scale(${eff.scale})`,
                transformOrigin: origin,
                ...(layer ? {position: "relative", zIndex: layer} : null),
                // A full-width wrapper lets clicks through to the map; its content turns
                // pointer events back on for itself.
                ...(clickThrough ? {pointerEvents: "none"} : null),
            }}
        >
            {/* Opacity is scoped to the content, never the controls, so a faded panel
                still has a fully legible toolbar when adjusting. */}
            <div className={contentClass} style={{opacity: eff.opacity}}>
                {children}
            </div>
            {/* The strip lets clicks through; only the handle and toolbar take the pointer,
                so empty space never blocks the map. */}
            <div className={cn("absolute left-0 right-0 z-30 flex pointer-events-none", alignJustify, vertCls)}>
                {visible ? (
                    <div
                        className="db-hud-panel relative pointer-events-auto flex items-center gap-1 px-1.5 py-1 select-none motion-safe:animate-[dbPop_120ms_var(--ease-out)]"
                        role="toolbar"
                        aria-label={`${label} layout controls`}
                    >
                        <button
                            type="button"
                            className={cn(gripBtn, "cursor-grab active:cursor-grabbing touch-none")}
                            onPointerDown={startMove}
                            title="Drag to move"
                            aria-label={`Move ${label}`}
                        >
                            <Icon name="grip" size={14} />
                        </button>
                        <button
                            type="button"
                            className={cn(gripBtn, "cursor-nwse-resize touch-none")}
                            onPointerDown={startResize}
                            title="Drag to resize"
                            aria-label={`Resize ${label}`}
                        >
                            <Icon name="maximize" size={13} />
                        </button>
                        <label
                            className="flex items-center gap-1 px-1"
                            title="Opacity"
                            onPointerDown={(e) => e.stopPropagation()}
                        >
                            <Icon name="contrast" size={13} className="text-dim" />
                            <input
                                type="range"
                                min={HUD_OPACITY_MIN}
                                max={HUD_OPACITY_MAX}
                                step={0.05}
                                value={eff.opacity}
                                className="w-14 h-[3px] accent-accent cursor-pointer"
                                aria-label={`${label} opacity`}
                                onInput={(e) => setLive({opacity: Number(e.target.value)})}
                                onChange={(e) => commit({opacity: Number(e.target.value)})}
                            />
                        </label>
                        <button
                            type="button"
                            className={gripBtn}
                            onClick={() => onReset?.()}
                            title="Reset this panel"
                            aria-label={`Reset ${label}`}
                        >
                            <Icon name="reset" size={13} />
                        </button>
                        <button
                            type="button"
                            className={gripBtn}
                            onClick={() => onChange({hidden: true})}
                            title="Hide this panel"
                            aria-label={`Hide ${label}`}
                        >
                            <Icon name="eye-off" size={13} />
                        </button>
                        <div className="w-px self-stretch bg-line-soft mx-0.5" aria-hidden="true" />
                        <button
                            type="button"
                            className={cn(gripBtn, "text-accent hover:text-accent")}
                            onClick={() => setOpen(false)}
                            title="Done"
                            aria-label={`Done adjusting ${label}`}
                        >
                            <Icon name="check" size={14} strokeWidth={2.2} />
                        </button>
                    </div>
                ) : (
                    <button
                        type="button"
                        className={cn(
                            "pointer-events-auto flex items-center gap-1 h-[19px] px-[7px] bg-panel-solid border border-line text-dim transition-[opacity,color,border-color] duration-[var(--dur-fast)] hover:text-text hover:border-line-2 focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]",
                            // Unseen, it takes no click meant for what is under it.
                            hovered ? "opacity-100" : "opacity-0 pointer-events-none focus-visible:opacity-100",
                        )}
                        onClick={openToolbar}
                        aria-label={`Adjust ${label}: move, resize, fade, or hide`}
                        title={`Adjust ${label}: move, resize, fade, or hide`}
                    >
                        <Icon name="sliders" size={12} />
                        <span className="text-[12px] font-medium leading-none">Adjust</span>
                    </button>
                )}
            </div>
        </div>
    );
}
