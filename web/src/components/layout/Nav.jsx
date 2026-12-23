import {useEffect, useState} from "react";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {button} from "../../constants/styles/VariantConstants.js";
import {NAV_LINKS} from "../../constants/navigation/NavLinkConstants.js";
import {isHomeRoute, useHashRoute} from "../../hooks/routing/useHashRoute.js";
import {useAccount} from "../../hooks/accounts/useAccount.js";
import {Wordmark} from "../brand/Wordmark.jsx";
import DomeMark from "../brand/DomeMark.jsx";
import AccountMenu from "../accounts/AccountMenu.jsx";
import NavLink from "./NavLink.jsx";
import MobileNav from "./MobileNav.jsx";
import {PlayNavLink} from "../landing/PlayCTA.jsx";

// How far down the home page its own Play Free button is out of sight.
const PAST_FIRST_SCREEN = 0.75;

export default function Nav({onSignIn}) {
    const {loading, signedIn} = useAccount();
    const [hash] = useHashRoute();
    const [scrolled, setScrolled] = useState(false);
    const [past, setPast] = useState(false);

    useEffect(() => {
        const onScroll = () => {
            setScrolled(window.scrollY > 8);
            setPast(window.scrollY > window.innerHeight * PAST_FIRST_SCREEN);
        };
        onScroll();
        window.addEventListener("scroll", onScroll, {passive: true});
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    // The first screen of the home page has a Play Free button already, and the download page is
    // where that button goes.
    const offerPlay = isHomeRoute(hash) ? past : !hash.startsWith("#/download");

    return (
        <header
            className={cn(
                "fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color] duration-[var(--dur)] ease-out-db",
                scrolled ? "border-line bg-bg" : "border-transparent bg-bg lg:bg-transparent",
            )}
        >
            <div className="mx-auto flex h-14 w-[min(1240px,100%-40px)] items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] lg:h-16 lg:w-[min(1240px,100%-64px)]">
                <a
                    href="#/"
                    onClick={() => window.scrollTo({top: 0, behavior: "smooth"})}
                    aria-label="DomeBreak home"
                    className="flex h-11 items-center gap-2.5 justify-self-start"
                >
                    <DomeMark className="h-[18px] text-text" />
                    <Wordmark className="text-[17px]" />
                </a>

                <nav aria-label="Site" className="hidden items-center gap-1 md:flex">
                    {NAV_LINKS.map((link) => (
                        <NavLink key={link.route} link={link} className="db-nav-link" />
                    ))}
                </nav>

                <div className="flex items-center gap-2 justify-self-end">
                    {offerPlay && <PlayNavLink />}
                    {loading ? (
                        <div className="hidden h-9 w-16 md:block" />
                    ) : signedIn ? (
                        <div className="hidden md:block">
                            <AccountMenu />
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={onSignIn}
                            className={cn(button({variant: "default", size: "sm"}), "hidden md:inline-flex")}
                        >
                            Sign In
                        </button>
                    )}
                    <MobileNav onSignIn={onSignIn} />
                </div>
            </div>
        </header>
    );
}
