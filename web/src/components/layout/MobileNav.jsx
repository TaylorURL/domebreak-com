import {useEffect, useState} from "react";
import {createPortal} from "react-dom";
import {AnimatePresence, motion, useReducedMotion} from "motion/react";
import {Menu, X, LogIn, LogOut, ShieldCheck} from "lucide-react";
import {scrollToId} from "../../utils/navigation/NavigationUtility.js";
import {button} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import useReleaseVersion from "../../hooks/releases/useReleaseVersion.js";
import {NAV_LINKS} from "../../constants/navigation/NavLinkConstants.js";
import {useAccount} from "../../hooks/accounts/useAccount.js";
import {Wordmark} from "../brand/Wordmark.jsx";
import DomeMark from "../brand/DomeMark.jsx";
import NavLink from "./NavLink.jsx";
import PlayCTA from "../landing/PlayCTA.jsx";

// The drawer renders on <body>, above the header. aria-controls links the button to it for
// screen readers.
const DRAWER_ID = "site-menu-drawer";

export default function MobileNav({onSignIn}) {
    const reduce = useReducedMotion();
    const {signedIn, isAdmin, signOut} = useAccount();
    const version = useReleaseVersion();
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (!open) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKey = (e) => e.key === "Escape" && setOpen(false);
        window.addEventListener("keydown", onKey);
        return () => {
            document.body.style.overflow = prev;
            window.removeEventListener("keydown", onKey);
        };
    }, [open]);

    // Closes the drawer when the screen gets wide enough for the desktop nav, or the page
    // would stay scroll-locked.
    useEffect(() => {
        if (!open) return;
        const mq = window.matchMedia("(min-width: 48rem)");
        const onChange = () => mq.matches && setOpen(false);
        mq.addEventListener("change", onChange);
        return () => mq.removeEventListener("change", onChange);
    }, [open]);

    const close = () => setOpen(false);

    const drawer = (
        <AnimatePresence>
            {open && (
                <motion.div
                    className="fixed inset-0 z-[120]"
                    initial={{opacity: 0}}
                    animate={{opacity: 1}}
                    exit={{opacity: 0}}
                    transition={{duration: 0.18}}
                >
                    <div aria-hidden className="absolute inset-0 bg-scrim " onClick={close} />

                    <motion.aside
                        id={DRAWER_ID}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Site menu"
                        initial={reduce ? {opacity: 0} : {transform: "translateX(100%)"}}
                        animate={reduce ? {opacity: 1} : {transform: "translateX(0%)"}}
                        exit={reduce ? {opacity: 0} : {transform: "translateX(100%)"}}
                        transition={{duration: 0.28, ease: [0.32, 0.72, 0, 1]}}
                        // Uses the visible height, since 100vh hides rows behind a phone's toolbar.
                        // Overscroll stays in the menu instead of scrolling the page.
                        className="db-scroll absolute right-0 top-0 flex h-[100dvh] max-h-[100dvh] w-[min(360px,88vw)] flex-col overflow-y-auto overscroll-contain border-l border-line bg-panel-solid"
                    >
                        <div className="flex h-14 items-center justify-between border-b border-line px-5">
                            <div className="flex items-center gap-2.5">
                                <DomeMark className="h-[18px] text-text" />
                                <Wordmark className="text-[17px]" />
                            </div>
                            <button
                                onClick={close}
                                aria-label="Close menu"
                                className="-mr-2 flex h-11 w-11 items-center justify-center rounded text-text "
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <nav aria-label="Site" className="flex-1 px-5 py-2">
                            {NAV_LINKS.map((link) => (
                                <NavLink
                                    key={link.route}
                                    link={link}
                                    onClick={close}
                                    className="flex h-14 items-center border-b border-hair font-display text-[22px] font-semibold text-text aria-[current=page]:text-cyan"
                                />
                            ))}
                        </nav>

                        <div className="border-t border-hair p-4">
                            <PlayCTA
                                className="w-full"
                                size="md"
                                onClick={() => {
                                    close();
                                    scrollToId("download");
                                }}
                            />

                            <div className="mt-3">
                                {signedIn ? (
                                    <div className="flex flex-col gap-1">
                                        {isAdmin && (
                                            <a
                                                href="#/admin"
                                                onClick={close}
                                                className="flex items-center gap-3 border border-transparent px-3 py-3 text-[15px] text-dim transition-colors duration-[var(--dur-fast)] hover:border-line-2 hover:bg-accent-soft hover:text-text"
                                            >
                                                <ShieldCheck size={15} />
                                                <span>Admin Panel</span>
                                            </a>
                                        )}
                                        <button
                                            onClick={() => {
                                                close();
                                                signOut();
                                            }}
                                            className="flex items-center gap-3 border border-transparent px-3 py-3 text-left text-[15px] text-dim transition-colors duration-[var(--dur-fast)] hover:border-[rgba(224,87,79,0.45)] hover:bg-[rgba(224,87,79,0.12)] hover:text-danger"
                                        >
                                            <LogOut size={15} />
                                            <span>Sign Out</span>
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => {
                                            close();
                                            onSignIn();
                                        }}
                                        className={cn(button({variant: "default"}), "w-full")}
                                    >
                                        <LogIn size={14} />
                                        <span>Sign In</span>
                                    </button>
                                )}
                            </div>

                            {version && (
                                <p className="mt-4 border-t border-hair pt-4 text-center font-mono text-[13px] text-faint tabular-nums">
                                    {`v${version}`}
                                </p>
                            )}
                        </div>
                    </motion.aside>
                </motion.div>
            )}
        </AnimatePresence>
    );

    return (
        <div className="md:hidden">
            <button
                onClick={() => setOpen(true)}
                aria-label="Open menu"
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={DRAWER_ID}
                className="-mr-2 flex h-11 w-11 items-center justify-center rounded text-text "
            >
                <Menu size={22} />
            </button>

            {/* Skipped in the prerender, which has no body, and a closed drawer renders
                nothing anyway. */}
            {typeof document !== "undefined" && createPortal(drawer, document.body)}
        </div>
    );
}
