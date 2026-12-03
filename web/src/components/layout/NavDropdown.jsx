import {useEffect, useId, useRef, useState} from "react";
import {AnimatePresence, motion, useReducedMotion} from "motion/react";
import {ChevronDown} from "lucide-react";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {panel} from "../../constants/styles/VariantConstants.js";
import NavMenuItem from "./NavMenuItem.jsx";

const HOVER_QUERY = "(hover: hover) and (pointer: fine)";

// Desktop nav dropdown. Opens on hover for pointers that hover (with a small
// close-delay so the pointer can travel to the panel) and on click for every
// pointer; closes on outside press, Escape, or selecting an item. The panel is
// a compact "mega menu" of NavMenuItems.
export default function NavDropdown({label, items}) {
    const reduce = useReducedMotion();
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    const closeTimer = useRef(null);
    const id = useId();

    // Anything from md up gets these dropdowns rather than the mobile drawer,
    // and that includes tablets and phones held in landscape. A tap there
    // synthesizes a mouseenter immediately before the click, so hover-to-open
    // would raise the panel and the click would toggle it straight back shut —
    // the menu never opens. Wire the hover handlers only where hover is real
    // and leave touch on the click toggle.
    // The prerender has no window to ask, and a pointer is not a property of a
    // document anyway. It renders the touch answer, which wires no handlers; the
    // browser then runs this initialiser for itself, because main.jsx mounts a
    // fresh render over the prerendered markup rather than hydrating it. The
    // effect below only follows the query once that answer is in.
    const [canHover, setCanHover] = useState(
        () => typeof window !== "undefined" && window.matchMedia(HOVER_QUERY).matches,
    );

    const clearClose = () => {
        if (closeTimer.current) {
            clearTimeout(closeTimer.current);
            closeTimer.current = null;
        }
    };
    const scheduleClose = () => {
        clearClose();
        closeTimer.current = setTimeout(() => setOpen(false), 200);
    };

    useEffect(() => {
        if (!open) return;
        // pointerdown, not mousedown: iOS only synthesizes mouse events over
        // elements it treats as clickable, so a tap on the page behind the panel
        // would otherwise leave it open with no way to dismiss it.
        const onDoc = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
        const onKey = (e) => e.key === "Escape" && setOpen(false);
        document.addEventListener("pointerdown", onDoc);
        window.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("pointerdown", onDoc);
            window.removeEventListener("keydown", onKey);
        };
    }, [open]);

    useEffect(() => {
        const mq = window.matchMedia(HOVER_QUERY);
        const onChange = () => setCanHover(mq.matches);
        mq.addEventListener("change", onChange);
        return () => mq.removeEventListener("change", onChange);
    }, []);

    useEffect(() => () => clearClose(), []);

    return (
        <div
            ref={ref}
            className="relative"
            onMouseEnter={
                canHover
                    ? () => {
                          clearClose();
                          setOpen(true);
                      }
                    : undefined
            }
            onMouseLeave={canHover ? scheduleClose : undefined}
        >
            <button
                onClick={() => setOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={id}
                className={cn(
                    "relative inline-flex items-center gap-2 px-3 py-2 text-[12.5px] font-medium transition-colors duration-[var(--dur-fast)] ease-out-db cursor-pointer",
                    // Open is an active state, so it takes the white text and
                    // the 2px accent rule the tab strips use; resting labels
                    // stay dim.
                    open
                        ? "text-text after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:bg-accent after:content-['']"
                        : "text-dim hover:text-text",
                )}
            >
                {label}
                <ChevronDown
                    size={13}
                    className={cn(
                        "text-faint transition-transform duration-[var(--dur)]",
                        open && "rotate-180 text-text",
                    )}
                />
            </button>

            <AnimatePresence>
                {open && (
                    // The space between the trigger and the panel is padding
                    // on this wrapper rather than an offset on the panel, so
                    // the pointer crossing it is still inside the element that
                    // holds the menu open.
                    <motion.div
                        initial={reduce ? {opacity: 0} : {opacity: 0, transform: "translateY(-6px) scale(0.98)"}}
                        animate={reduce ? {opacity: 1} : {opacity: 1, transform: "translateY(0px) scale(1)"}}
                        exit={reduce ? {opacity: 0} : {opacity: 0, transform: "translateY(-6px) scale(0.98)"}}
                        transition={{duration: 0.16, ease: [0.23, 1, 0.32, 1]}}
                        style={{transformOrigin: "top left"}}
                        className="absolute left-0 top-full w-[300px] pt-3"
                    >
                        <div id={id} role="menu" aria-label={label} className={cn(panel({frame: "glass"}), "p-2")}>
                            {items.map((it) => (
                                <NavMenuItem key={it.label} item={it} onDone={() => setOpen(false)} />
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
