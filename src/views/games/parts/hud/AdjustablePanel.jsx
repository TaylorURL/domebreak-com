import {useCallback, useEffect, useLayoutEffect, useRef, useState} from "react";
import Icon from "../../../../components/icons/Icon.jsx";
import {
    HUD_OPACITY_MAX,
    HUD_OPACITY_MIN,
    HUD_SCALE_MAX,
    HUD_SCALE_MIN,
} from "../../../../services/hud/HUDLayoutService.js";
import {addHUDPanel} from "../../../../services/hud/HUDBoxService.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {clamp} from "../../../../utils/math/MathUtility.js";
// Drag distance (px) that spans the full resize range floor→ceiling.
const RESIZE_SENSITIVITY = 320;
const SHARE = {left: 0, top: 0, center: 0.5, right: 1, bottom: 1};

// The toolbar opens on click and stays open, since a hover toolbar closes before the
// pointer reaches it. Set `spans` for a full-width panel, which only moves up and down: the narrowest its content
// can be laid out, in px. HUDBoxService decides where the panel ends up.
export default function AdjustablePanel({
    panel,
    onChange,
    onReset,
    origin = "top left",
    resizeDir = {x: 1, y: 1},
    className,
    contentClass,
    tabAlign = "left",
    clickThrough = false,
    spans = 0,
    label,
    children,
}) {
    const rootRef = useRef(null);
    // Toolbar drops below the panel when there isn't room for it above (e.g. the
    // panel is snapped flush to the top edge), so the controls stay on-screen.
    const [below, setBelow] = useState(false);
    // Holds the value during a drag, so motion is smooth and the save waits for release.
    const [live, setLive] = useState(null);
    // Whether the toolbar is open. Done, an outside click or Escape closes it.
    const [open, setOpen] = useState(false);
    // Purely cosmetic: reveal the small adjust handle while the pointer is over the
    // panel, so it doesn't clutter the map during play but is there when wanted.
    const [hovered, setHovered] = useState(false);
    const boxRef = useRef(null);
    const {dx, dy, scale, hidden} = panel;
    const [ox, oy] = spans ? ["left", "top"] : origin.split(" ").reverse();

    useLayoutEffect(() => {
        if (hidden) return;
        const box = addHUDPanel(rootRef.current, {origin: [SHARE[ox], SHARE[oy]], wide: spans});
        boxRef.current = box;
        return () => box.remove();
    }, [hidden, ox, oy, spans]);
    useLayoutEffect(() => {
        if (!hidden) boxRef.current.place({dx, dy, scale});
    }, [dx, dy, scale, hidden, ox, oy, spans]);

    // The toolbar is about 32px tall and 230px wide, so it goes below a panel near the top and grows toward
    // the middle of the screen from a panel near a side.
    const [side, setSide] = useState(tabAlign);
    const aimToolbar = useCallback(() => {
        const r = rootRef.current?.getBoundingClientRect();
        if (!r) return;
        setBelow(r.top < 44);
        if (tabAlign !== "center") setSide(r.left + r.width / 2 < window.innerWidth / 2 ? "left" : "right");
    }, [tabAlign]);
    const openToolbar = useCallback(() => {
        aimToolbar();
        setOpen(true);
    }, [aimToolbar]);

    // A pinned toolbar must always be dismissible, so it never traps the pointer:
    // any pointerdown outside the panel, or Escape, closes it.
    useEffect(() => {
        if (!open) return;
        const onDown = (e) => {
            if (!rootRef.current?.contains(e.target)) setOpen(false);
        };
        const onKey = (e) => {
            if (e.key === "Escape") setOpen(false);
        };
        window.addEventListener("pointerdown", onDown, true);
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("pointerdown", onDown, true);
            window.removeEventListener("keydown", onKey);
        };
    }, [open]);

    const commit = useCallback(
        (patch) => {
            setLive(null);
            onChange(patch);
        },
        [onChange],
    );

    // Follows the pointer from a press on one of the handles until it lets go.
    const track = useCallback(
        (e, wantAt, settleAt) => {
            if (e.button != null && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            const startX = e.clientX,
                startY = e.clientY;
            // From where the panel stands now, which may be aside of its own place.
            const from = boxRef.current.shown();
            let shown = null;
            const move = (ev) => {
                shown = boxRef.current?.place(wantAt(from, ev.clientX - startX, ev.clientY - startY), true);
                aimToolbar();
            };
            const up = () => {
                window.removeEventListener("pointermove", move);
                window.removeEventListener("pointerup", up);
                if (shown) onChange(settleAt(shown));
                aimToolbar();
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
        },
        [aimToolbar, onChange],
    );
    const startMove = (e) =>
        track(
            e,
            (from, x, y) => ({dx: spans ? 0 : from.dx + x, dy: from.dy + y, scale: from.scale}),
            (shown) => (spans ? shown : boxRef.current.toEdge()),
        );
    // Dragging away from the corner the panel is docked at grows it, toward it shrinks it.
    const startResize = (e) =>
        track(
            e,
            (from, x, y) => ({
                dx: from.dx,
                dy: from.dy,
                scale: clamp(
                    from.scale + (x * resizeDir.x + y * resizeDir.y) / RESIZE_SENSITIVITY,
                    HUD_SCALE_MIN,
                    HUD_SCALE_MAX,
                ),
            }),
            (shown) => shown,
        );

    if (hidden) return null;

    const eff = live ? {...panel, ...live} : panel;
    const visible = open || !!live;
    const gripBtn =
        "w-6 h-6 grid place-items-center text-dim transition-[color,background] duration-[var(--dur-fast)] ease-out-db hover:text-accent hover:bg-accent-soft focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]";
    const alignJustify = side === "center" ? "justify-center" : side === "right" ? "justify-end" : "justify-start";
    // Drop below the panel only when there's no room above; the small offset (pt/pb)
    // floats the handle/toolbar just off the panel edge.
    const vertCls = below ? "top-full pt-1.5" : "bottom-full pb-1.5";

    return (
        <div
            ref={rootRef}
            className={className}
            // pointerover/out bubble up from the children, so hover works even when the
            // wrapper has pointer-events:none.
            onPointerOver={() => setHovered(true)}
            onPointerOut={(e) => {
                if (!(e.relatedTarget instanceof Node) || !rootRef.current?.contains(e.relatedTarget))
                    setHovered(false);
            }}
            onFocusCapture={() => setHovered(true)}
            onBlurCapture={(e) => {
                if (!(e.relatedTarget instanceof Node) || !rootRef.current?.contains(e.relatedTarget))
                    setHovered(false);
            }}
            style={{
                transformOrigin: spans ? "top left" : origin,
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
                        className="db-hud-panel db-hud-solid relative pointer-events-auto flex items-center gap-1 px-1.5 py-1 select-none motion-safe:animate-[dbPop_120ms_var(--ease-out)]"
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
                            "pointer-events-auto flex items-center gap-1 h-[19px] px-[7px] bg-panel-solid border border-line text-dim transition-[opacity,color,border-color] duration-[var(--dur-fast)] hover:text-text hover:border-line-2 focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] rounded-sm",
                            hovered ? "opacity-100" : "opacity-0 focus-visible:opacity-100",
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
