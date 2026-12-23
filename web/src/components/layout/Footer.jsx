import {NAV_LINKS} from "../../constants/navigation/NavMenuConstants.js";
import {container} from "../../constants/styles/VariantConstants.js";
import useReleaseVersion from "../../hooks/releases/useReleaseVersion.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {Wordmark} from "../brand/Wordmark.jsx";
import GameIcon from "../icons/GameIcon.jsx";
import NavLink from "./NavLink.jsx";

const LINK =
    "flex min-h-[44px] cursor-pointer items-center text-[15px] text-dim transition-colors duration-[var(--dur-fast)] hover:text-text md:min-h-0 md:py-1.5";

export default function Footer({onShowShortcuts}) {
    const version = useReleaseVersion();
    return (
        <footer className="border-t border-line bg-bg">
            <div className={cn(container(), "flex flex-col gap-10 py-12 md:flex-row md:justify-between md:py-14")}>
                <div>
                    <div className="flex items-center gap-2.5">
                        <GameIcon name="dome" size={24} className="text-text" />
                        <Wordmark className="text-[20px]" />
                    </div>
                    <p className="mt-4 text-[15px] text-dim">Made solo by Trenton Taylor</p>
                    {version && <p className="mt-1 font-mono text-[13px] text-faint">Version {version}</p>}
                </div>
                <div className="grid grid-cols-2 gap-x-10 md:gap-x-20">
                    <nav aria-label="Footer" className="flex flex-col">
                        {NAV_LINKS.map((link) => (
                            <NavLink key={link.label} link={link} className={LINK} />
                        ))}
                    </nav>
                    <div className="flex flex-col items-start">
                        <a href="#/privacy" className={LINK}>
                            Privacy
                        </a>
                        <a href="#/terms" className={LINK}>
                            Terms
                        </a>
                        <button type="button" onClick={onShowShortcuts} className={cn(LINK, "pointer-coarse:hidden")}>
                            Keyboard Shortcuts
                        </button>
                    </div>
                </div>
            </div>
        </footer>
    );
}
