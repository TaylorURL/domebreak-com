import {useEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {AnimatePresence, motion, useReducedMotion} from "motion/react";
import {Menu, X} from "lucide-react";
import {button} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {LEGAL_LINKS, NAV_LINKS} from "../../constants/navigation/NavConstants.js";
import {useAccount} from "../../hooks/accounts/useAccount.js";
import {DomeMark} from "../brand/DomeMark.jsx";
import {Wordmark} from "../brand/Wordmark.jsx";
import PlayCTA from "../landing/PlayCTA.jsx";

const SHEET_ID = "site-menu";
const ICON_BUTTON =
    "-mr-3 flex h-11 w-11 cursor-pointer items-center justify-center text-text transition-colors duration-[var(--dur-fast)] hover:text-dim";
const SMALL_LINK = "flex h-11 items-center text-[15px] text-dim transition-colors hover:text-text";

// The phone menu: one solid sheet over the page. It renders on <body>, so no parent can crop it.
export default function MobileNav({onSignIn}) {
    const reduce = useReducedMotion();
    const {signedIn, isAdmin, signOut} = useAccount();
    const [open, setOpen] = useState(false);
    const sheetRef = useRef(null);
    const openerRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        const opener = openerRef.current;
        const before = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        sheetRef.current?.querySelector("button")?.focus();
        const onKey = (e) => {
            if (e.key === "Escape") return setOpen(false);
            if (e.key !== "Tab") return;
            const stops = [...(sheetRef.current?.querySelectorAll("a[href],button") ?? [])];
            const edge = e.shiftKey ? stops[0] : stops.at(-1);
            if (document.activeElement !== edge) return;
            e.preventDefault();
            (e.shiftKey ? stops.at(-1) : stops[0]).focus();
        };
        // The desktop links replace the menu at this width, and an open sheet would hold the page locked.
        const wide = window.matchMedia("(min-width: 48rem)");
        const onWide = () => wide.matches && setOpen(false);
        window.addEventListener("keydown", onKey);
        wide.addEventListener("change", onWide);
        return () => {
            document.body.style.overflow = before;
            window.removeEventListener("keydown", onKey);
            wide.removeEventListener("change", onWide);
            opener?.focus();
        };
    }, [open]);

    const close = () => setOpen(false);

    const sheet = (
        <AnimatePresence>
            {open && (
                <motion.div
                    id={SHEET_ID}
                    ref={sheetRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Site menu"
                    initial={reduce ? {opacity: 0} : {opacity: 0, transform: "translateY(-12px)"}}
                    animate={reduce ? {opacity: 1} : {opacity: 1, transform: "translateY(0px)"}}
                    exit={{opacity: 0}}
                    transition={{duration: 0.22, ease: [0.23, 1, 0.32, 1]}}
                    // The visible height, since 100vh hides rows behind a phone's toolbar.
                    className="fixed inset-0 z-[120] flex h-[100dvh] flex-col overflow-y-auto overscroll-contain bg-panel-solid px-5 text-text md:hidden"
                >
                    <div className="flex h-16 shrink-0 items-center justify-between">
                        <span className="flex items-center gap-3">
                            <DomeMark size={28} />
                            <Wordmark className="text-[16px]" />
                        </span>
                        <button type="button" onClick={close} aria-label="Close menu" className={ICON_BUTTON}>
                            <X size={22} />
                        </button>
                    </div>

                    <nav aria-label="Main" className="mt-6">
                        <ul>
                            {NAV_LINKS.map(({label, href}) => (
                                <li key={label} className="border-t border-line last:border-b">
                                    <a
                                        href={href}
                                        onClick={close}
                                        className="flex h-16 items-center text-[26px] font-semibold tracking-[-0.01em]"
                                    >
                                        {label}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </nav>

                    <div className="mt-auto flex flex-col gap-3 pt-10 pb-6">
                        <PlayCTA onClick={close} />
                        {signedIn ? (
                            <>
                                {isAdmin && (
                                    <a href="#/admin" onClick={close} className={button({size: "lg"})}>
                                        Admin Panel
                                    </a>
                                )}
                                <button
                                    type="button"
                                    onClick={() => {
                                        close();
                                        signOut();
                                    }}
                                    className={button({size: "lg"})}
                                >
                                    Sign Out
                                </button>
                            </>
                        ) : (
                            <button
                                type="button"
                                onClick={() => {
                                    close();
                                    onSignIn();
                                }}
                                className={button({size: "lg"})}
                            >
                                Sign In
                            </button>
                        )}
                        <div className="mt-2 flex gap-6">
                            {LEGAL_LINKS.map(({label, href}) => (
                                <a key={label} href={href} onClick={close} className={SMALL_LINK}>
                                    {label}
                                </a>
                            ))}
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );

    return (
        <div className="md:hidden">
            <button
                ref={openerRef}
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Open menu"
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? SHEET_ID : undefined}
                className={cn(ICON_BUTTON)}
            >
                <Menu size={22} />
            </button>

            {/* Skipped in the prerender, which has no body. */}
            {typeof document !== "undefined" && createPortal(sheet, document.body)}
        </div>
    );
}
