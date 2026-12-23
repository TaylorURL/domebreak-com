import {useEffect, useState} from "react";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {button, container} from "../../constants/styles/VariantConstants.js";
import {scrollToId, toTopIfHere} from "../../utils/navigation/NavigationUtility.js";
import {HERO_PLAY_ID, NAV_LINKS} from "../../constants/navigation/NavConstants.js";
import {useAccount} from "../../hooks/accounts/useAccount.js";
import {isContactRoute, isDownloadRoute, isWikiRoute} from "../../hooks/routing/useHashRoute.js";
import {DomeMark} from "../brand/DomeMark.jsx";
import {Wordmark} from "../brand/Wordmark.jsx";
import AccountMenu from "../accounts/AccountMenu.jsx";
import MobileNav from "./MobileNav.jsx";
import PlayCTA from "../landing/PlayCTA.jsx";

// Only the pages with a link of their own light up; the rest leave every link quiet.
const ON_ROUTE = {wiki: isWikiRoute, download: isDownloadRoute, contact: isContactRoute};

const BAR_PX = 64;

export default function Nav({onSignIn}) {
    const {loading, signedIn} = useAccount();
    const [scrolled, setScrolled] = useState(false);
    const [offersPlay, setOffersPlay] = useState(false);

    useEffect(() => {
        const onScroll = () => {
            setScrolled(window.scrollY > 24);
            const heroPlay = document.getElementById(HERO_PLAY_ID);
            setOffersPlay(!heroPlay || heroPlay.getBoundingClientRect().bottom < BAR_PX);
        };
        onScroll();
        window.addEventListener("scroll", onScroll, {passive: true});
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    return (
        <header
            className={cn(
                "fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color] duration-300 ease-out-db",
                scrolled ? "border-line bg-chrome-strong" : "border-transparent bg-transparent",
            )}
        >
            <nav aria-label="Main" className={cn(container(), "flex h-16 items-center gap-3 md:gap-8")}>
                <button
                    type="button"
                    onClick={() => scrollToId("top")}
                    className="flex h-11 cursor-pointer items-center gap-3 text-text"
                    aria-label="DomeBreak home"
                >
                    <DomeMark size={28} />
                    <Wordmark className="text-[16px] max-[359px]:hidden" />
                </button>

                <ul className="hidden items-center md:flex">
                    {NAV_LINKS.map(({label, href, route}) => {
                        const here = ON_ROUTE[route]?.() ?? false;
                        return (
                            <li key={label}>
                                <a
                                    href={href}
                                    onClick={toTopIfHere}
                                    aria-current={here ? "page" : undefined}
                                    className={cn(
                                        "flex h-11 items-center px-3 text-[15px] font-medium transition-colors duration-[var(--dur-fast)] hover:text-text",
                                        here ? "text-text" : "text-soft",
                                    )}
                                >
                                    {label}
                                </a>
                            </li>
                        );
                    })}
                </ul>

                <div className="ml-auto flex items-center gap-2">
                    {loading ? (
                        <div className="hidden h-10 w-10 rounded-sm border border-line bg-panel-solid md:block" />
                    ) : signedIn ? (
                        <div className="hidden md:block">
                            <AccountMenu />
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={onSignIn}
                            className={cn(button({variant: "ghost"}), "hidden text-text md:inline-flex")}
                        >
                            Sign In
                        </button>
                    )}
                    {/* On phones it waits until the first screen's own Play Free has scrolled away. */}
                    <PlayCTA
                        size="md"
                        onSignIn={onSignIn}
                        className={cn("h-11 md:h-10", !offersPlay && "max-md:invisible")}
                    />
                    <MobileNav onSignIn={onSignIn} />
                </div>
            </nav>
        </header>
    );
}
