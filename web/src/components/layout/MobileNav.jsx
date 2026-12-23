import {useEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {LogIn, LogOut, Menu, ShieldCheck, X} from "lucide-react";
import {NAV_LINKS} from "../../constants/navigation/NavMenuConstants.js";
import {button} from "../../constants/styles/VariantConstants.js";
import {useAccount} from "../../hooks/accounts/useAccount.js";
import useReleaseVersion from "../../hooks/releases/useReleaseVersion.js";
import {scrollToId} from "../../utils/navigation/NavigationUtility.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import PlayCTA from "../landing/PlayCTA.jsx";
import NavLink from "./NavLink.jsx";

const MENU_ID = "site-menu";
const ROW =
    "flex min-h-[56px] w-full items-center gap-3 border-b border-line text-left font-display text-[24px] font-semibold cursor-pointer";

// Rendered on <body> so the page behind can be made inert while the menu is open. The header stays above it, so the
// button that opened it is the one that closes it.
export default function MobileNav({onSignIn}) {
    const {signedIn, isAdmin, signOut} = useAccount();
    const version = useReleaseVersion();
    const [open, setOpen] = useState(false);
    const toggle = useRef(null);
    const menu = useRef(null);
    const close = () => setOpen(false);

    useEffect(() => {
        if (!open) return;
        const opener = toggle.current;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const page = [...document.querySelectorAll("main, footer")];
        for (const part of page) part.inert = true;
        menu.current?.querySelector("a, button")?.focus({preventScroll: true});
        const onKey = (event) => {
            if (event.key === "Escape") close();
            if (event.key !== "Tab") return;
            const stops = [opener, ...menu.current.querySelectorAll("a, button")];
            const next = stops.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1);
            event.preventDefault();
            stops[(next + stops.length) % stops.length].focus();
        };
        const wide = window.matchMedia("(min-width: 48rem)");
        const onWide = () => wide.matches && close();
        window.addEventListener("keydown", onKey);
        wide.addEventListener?.("change", onWide);
        return () => {
            document.body.style.overflow = overflow;
            for (const part of page) part.inert = false;
            window.removeEventListener("keydown", onKey);
            wide.removeEventListener?.("change", onWide);
            opener?.focus({preventScroll: true});
        };
    }, [open]);

    const sheet = (
        <div
            ref={menu}
            id={MENU_ID}
            role="dialog"
            aria-label="Site menu"
            className="menu-sheet db-scroll fixed inset-x-0 bottom-0 top-[var(--header)] z-40 flex flex-col overflow-y-auto overscroll-contain bg-bg px-5 pt-3 pb-8 md:hidden"
        >
            <nav aria-label="Menu">
                {NAV_LINKS.map((link) => (
                    <NavLink key={link.label} link={link} onDone={close} className={ROW} />
                ))}
            </nav>
            <PlayCTA
                className="mt-7 w-full"
                onClick={() => {
                    close();
                    scrollToId("download");
                }}
            />
            {signedIn ? (
                <div className="mt-3 flex flex-col gap-3">
                    {isAdmin && (
                        <a href="#/admin" onClick={close} className={cn(button({size: "lg"}), "w-full")}>
                            <ShieldCheck size={16} aria-hidden />
                            Admin Panel
                        </a>
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            close();
                            signOut();
                        }}
                        className={cn(button({size: "lg"}), "w-full")}
                    >
                        <LogOut size={16} aria-hidden />
                        Sign Out
                    </button>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => {
                        close();
                        onSignIn();
                    }}
                    className={cn(button({size: "lg"}), "mt-3 w-full")}
                >
                    <LogIn size={16} aria-hidden />
                    Sign In
                </button>
            )}
            {version && <p className="mt-auto pt-8 font-mono text-[13px] text-faint">Version {version}</p>}
        </div>
    );

    return (
        <div className="md:hidden">
            <button
                ref={toggle}
                type="button"
                onClick={() => setOpen((was) => !was)}
                aria-label={open ? "Close menu" : "Open menu"}
                aria-expanded={open}
                aria-controls={MENU_ID}
                className="-mr-3 flex h-11 w-11 cursor-pointer items-center justify-center text-text"
            >
                {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
            </button>
            {open && createPortal(sheet, document.body)}
        </div>
    );
}
