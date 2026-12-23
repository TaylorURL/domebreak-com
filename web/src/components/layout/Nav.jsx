import {button, container} from "../../constants/styles/VariantConstants.js";
import {NAV_LINKS} from "../../constants/navigation/NavMenuConstants.js";
import {useAccount} from "../../hooks/accounts/useAccount.js";
import {useHashRoute} from "../../hooks/routing/useHashRoute.js";
import {scrollToId} from "../../utils/navigation/NavigationUtility.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import AccountMenu from "../accounts/AccountMenu.jsx";
import {Wordmark} from "../brand/Wordmark.jsx";
import GameIcon from "../icons/GameIcon.jsx";
import {PlayNavLink} from "../landing/PlayCTA.jsx";
import MobileNav from "./MobileNav.jsx";
import NavLink from "./NavLink.jsx";

export default function Nav({onSignIn}) {
    const {loading, signedIn} = useAccount();
    const [hash] = useHashRoute();
    const isCurrent = ({href}) => href.startsWith("#/") && hash.startsWith(href);

    return (
        <header className="fixed inset-x-0 top-0 z-50 border-b border-line bg-bg">
            <nav aria-label="Main" className={cn(container(), "flex h-[calc(var(--header)-1px)] items-center")}>
                <button
                    type="button"
                    onClick={() => scrollToId("top")}
                    className="flex h-11 cursor-pointer items-center gap-2.5"
                    aria-label="DomeBreak home"
                >
                    <GameIcon name="dome" size={22} className="text-text" />
                    <Wordmark className="text-[17px]" />
                </button>

                <div className="ml-10 hidden h-full items-center gap-1 md:flex">
                    {NAV_LINKS.map((link) => (
                        <NavLink
                            key={link.label}
                            link={link}
                            current={isCurrent(link)}
                            className={cn(
                                "flex h-full items-center border-y-2 border-t-transparent px-3 text-[15px] font-semibold transition-colors duration-[var(--dur-fast)]",
                                isCurrent(link)
                                    ? "border-b-text text-text"
                                    : "border-b-transparent text-dim hover:text-text",
                            )}
                        />
                    ))}
                </div>

                <div className="ml-auto flex items-center gap-2">
                    {loading ? (
                        <div className="hidden h-9 w-9 rounded-sm border border-line md:block" />
                    ) : signedIn ? (
                        <div className="hidden md:block">
                            <AccountMenu />
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={onSignIn}
                            className={cn(button({variant: "ghost", size: "sm"}), "hidden text-[15px] md:inline-flex")}
                        >
                            Sign In
                        </button>
                    )}
                    <PlayNavLink className="hidden md:inline-flex" />
                    <MobileNav onSignIn={onSignIn} />
                </div>
            </nav>
        </header>
    );
}
