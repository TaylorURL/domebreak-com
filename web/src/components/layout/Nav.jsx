import {useEffect, useState} from "react";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {button} from "../../constants/styles/VariantConstants.js";
import {scrollToId} from "../../utils/navigation/NavigationUtility.js";
import {NAV_MENUS} from "../../constants/navigation/NavMenuConstants.js";
import {useAccount} from "../../hooks/accounts/useAccount.js";
import {Wordmark} from "../brand/Primitives.jsx";
import GameIcon from "../icons/GameIcon.jsx";
import AccountMenu from "../accounts/AccountMenu.jsx";
import NavDropdown from "./NavDropdown.jsx";
import MobileNav from "./MobileNav.jsx";
import {PlayNavLink} from "../landing/PlayCTA.jsx";

export default function Nav({onSignIn}) {
    const {loading, signedIn} = useAccount();
    const [scrolled, setScrolled] = useState(false);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 24);
        onScroll();
        window.addEventListener("scroll", onScroll, {passive: true});
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    return (
        <header
            className={cn(
                // Once scrolled, the bar gets dark glass and a bottom line. Lighter glass
                // would let the page behind show through the links.
                "fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300 ease-out-db",
                scrolled
                    ? "border-b border-line bg-chrome-strong backdrop-blur-[10px]"
                    : "border-b border-transparent bg-transparent",
            )}
        >
            <nav className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-5 sm:px-8">
                <button
                    onClick={() => scrollToId("top")}
                    // Same height as the menu buttons, so the logo lines up with them.
                    className="flex h-11 items-center gap-3 cursor-pointer"
                    aria-label="DomeBreak home"
                >
                    <GameIcon name="dome" size={22} className="text-text" />
                    <Wordmark className="text-[16px]" />
                    <span className="hidden text-[12px] font-medium text-faint lg:inline">Global Missile Command</span>
                </button>

                {/* Desktop menu cluster — the grouped dropdowns. The bar's one
                    call to action is the Play Free button on the right. */}
                <div className="hidden items-center md:flex">
                    {NAV_MENUS.map((group) => (
                        <NavDropdown key={group.label} label={group.label} items={group.items} />
                    ))}
                </div>

                <div className="flex items-center gap-2 sm:gap-2">
                    <PlayNavLink className="hidden sm:inline-flex" />

                    {loading ? (
                        <div className="hidden h-9 w-9 border border-line bg-panel md:block" />
                    ) : signedIn ? (
                        <div className="hidden md:block">
                            <AccountMenu />
                        </div>
                    ) : (
                        <button
                            onClick={onSignIn}
                            className={cn(button({variant: "ghost", size: "sm"}), "hidden md:inline-flex")}
                        >
                            Sign In
                        </button>
                    )}

                    <MobileNav onSignIn={onSignIn} />
                </div>
            </nav>
        </header>
    );
}
