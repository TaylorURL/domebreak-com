import {cloneElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {clamp} from "../../../../utils/math/MathUtility.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// The hover delay. For SKIP_MS after one closes, the next opens at once, so sliding along
// a row of icons shows each name.
const DELAY_MS = 250;
const SKIP_MS = 400;
// The gap between a float and the control it belongs to, and the margin it
// keeps from the window's edge.
const GAP = 8;
const EDGE = 8;
// The sides a float tries, in turn: the one it asks for, the one opposite, then
// the two across. It flips before it runs off the window.
const SIDES = {
    top: ["top", "bottom", "right", "left"],
    bottom: ["bottom", "top", "right", "left"],
    left: ["left", "right", "top", "bottom"],
    right: ["right", "left", "top", "bottom"],
};

// When the last open tooltip closed, which is what the skip window counts from.
// Every tooltip shares it, so it lives here rather than in any one of them.
let lastClosed = 0;
const noteClosed = () => {
    lastClosed = Date.now();
};
const inSkipWindow = () => Date.now() - lastClosed < SKIP_MS;

// Places a float on the first side in SIDES where it fits, kept inside the window. An
// unchanged position isn't rewritten, since the HUD re-renders every tick.
function place(el, r, side, align) {
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const at = (s) => {
        if (s === "top" || s === "bottom") {
            const y = s === "top" ? r.top - GAP - h : r.bottom + GAP;
            const x = align === "start" ? r.left : align === "end" ? r.right - w : r.left + (r.width - w) / 2;
            return {x, y, fits: s === "top" ? y >= EDGE : y + h <= vh - EDGE};
        }
        const x = s === "left" ? r.left - GAP - w : r.right + GAP;
        const y = align === "start" ? r.top : align === "end" ? r.bottom - h : r.top + (r.height - h) / 2;
        return {x, y, fits: s === "left" ? x >= EDGE : x + w <= vw - EDGE};
    };
    const p = SIDES[side].map(at).find((c) => c.fits) || at(side);
    const left = `${Math.round(clamp(p.x, EDGE, vw - EDGE - w))}px`;
    const top = `${Math.round(clamp(p.y, EDGE, vh - EDGE - h))}px`;
    if (el.style.left !== left) el.style.left = left;
    if (el.style.top !== top) el.style.top = top;
}

// Whether focus came from the keyboard. A click also focuses a button, and that must not
// reopen the tooltip the click closed.
function keyboardFocus(el) {
    try {
        return el.matches(":focus-visible");
    } catch {
        return true;
    }
}

// Rendered in a portal on <body> so nothing in the HUD can clip or cover it. It is placed
// again after every render, so it stays inside the window when its size changes. `beside` is a container the float
// must clear sideways, while it stays level with its anchor.
export function HudFloat({anchor, beside, side = "top", align = "center", className, children, ...rest}) {
    const ref = useRef(null);
    useLayoutEffect(() => {
        const a = anchor.current;
        if (!a || !ref.current) return;
        const r = a.getBoundingClientRect();
        const box = beside?.current?.getBoundingClientRect();
        place(
            ref.current,
            box
                ? {left: box.left, right: box.right, width: box.width, top: r.top, bottom: r.bottom, height: r.height}
                : r,
            side,
            align,
        );
    });
    return createPortal(
        <div ref={ref} className={cn(className, "fixed left-0 top-0 z-50")} {...rest}>
            {children}
        </div>,
        document.body,
    );
}

// Used instead of the browser tooltip, which is slow, unstyled and ignores the keyboard.
// `truncatedOnly` opens it only when the control's label is cut off.
export default function HUDTooltip({
    label,
    hint,
    detail,
    side = "top",
    truncatedOnly = false,
    disabled = false,
    children,
}) {
    const id = useId();
    const ref = useRef(null);
    const timer = useRef(0);
    // Set by a press and cleared when the pointer leaves, so the tooltip a click
    // closed stays closed while the pointer is still on the control.
    const pressed = useRef(false);
    const [open, setOpen] = useState(false);
    const shown = open && !disabled;

    const own = children.props;
    const ownRef = own.ref;
    const setRef = useCallback(
        (node) => {
            ref.current = node;
            if (typeof ownRef === "function") ownRef(node);
            else if (ownRef) ownRef.current = node;
        },
        [ownRef],
    );

    // Escape closes it from anywhere without moving focus, and without
    // swallowing the key: whatever else Escape does still happens.
    useEffect(() => {
        if (!shown) return;
        const onKey = (e) => {
            if (e.key !== "Escape") return;
            noteClosed();
            setOpen(false);
        };
        document.addEventListener("keydown", onKey, true);
        return () => document.removeEventListener("keydown", onKey, true);
    }, [shown]);

    useEffect(() => {
        const t = timer;
        return () => clearTimeout(t.current);
    }, []);

    const wanted = () => !truncatedOnly || (ref.current && ref.current.scrollWidth > ref.current.clientWidth);
    const hide = () => {
        clearTimeout(timer.current);
        if (shown) noteClosed();
        setOpen(false);
    };
    const chain = (name, fn) => (e) => {
        own[name]?.(e);
        fn(e);
    };

    const trigger = cloneElement(children, {
        ref: setRef,
        "aria-describedby": [own["aria-describedby"], shown && id].filter(Boolean).join(" ") || undefined,
        // A held button means the pointer is dragging something across the HUD,
        // and a touch has no hover to rest; neither opens a tooltip.
        onPointerEnter: chain("onPointerEnter", (e) => {
            if (e.pointerType === "touch" || e.buttons) return;
            clearTimeout(timer.current);
            const reveal = () => {
                if (!pressed.current && wanted()) setOpen(true);
            };
            if (inSkipWindow()) reveal();
            else timer.current = setTimeout(reveal, DELAY_MS);
        }),
        onPointerLeave: chain("onPointerLeave", () => {
            pressed.current = false;
            hide();
        }),
        onPointerDown: chain("onPointerDown", () => {
            pressed.current = true;
            hide();
        }),
        onFocus: chain("onFocus", (e) => {
            if (!keyboardFocus(e.currentTarget) || !wanted()) return;
            clearTimeout(timer.current);
            setOpen(true);
        }),
        onBlur: chain("onBlur", hide),
    });

    return (
        <>
            {trigger}
            {shown && (
                <HudFloat
                    anchor={ref}
                    side={side}
                    id={id}
                    role="tooltip"
                    className="db-hud-panel db-tip w-max max-w-[260px] px-[9px] py-[6px] pointer-events-none"
                >
                    <span className="flex items-center gap-[10px] text-[12px] font-medium leading-[1.35] text-text">
                        {label}
                        {hint && <kbd className="db-kbd ml-auto">{hint}</kbd>}
                    </span>
                    {detail && <span className="block mt-[2px] text-[12px] leading-[1.35] text-faint">{detail}</span>}
                </HudFloat>
            )}
        </>
    );
}
