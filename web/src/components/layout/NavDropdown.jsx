import {useEffect, useId, useRef, useState} from "react";
import {AnimatePresence, motion, useReducedMotion} from "motion/react";
import {ChevronDown} from "lucide-react";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {panel} from "../../constants/styles/VariantConstants.js";
import NavMenuItem from "./NavMenuItem.jsx";

const HOVER_QUERY = "(hover: hover) and (pointer: fine)";

// Opens on hover (with a short close delay so the mouse can reach the panel) or on click.
// Closes on an outside click, Escape, or picking an item.
export default function NavDropdown({label, items}) {
    const reduce = useReducedMotion();
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    const closeTimer = useRef(null);
    const id = useId();

    // Hover opening is only for real mice: on touch, a tap fires hover then click, which
    // would open and close the menu at once. The prerender assumes touch.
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
        // pointerdown, because on iOS a tap outside the panel may not fire mousedown.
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
                    // An open menu gets white text and a blue underline, like an active tab.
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
                    // The gap is padding, so the mouse stays inside the menu while crossing it.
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
