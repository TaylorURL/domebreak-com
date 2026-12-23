import {LEGAL_LINKS, NAV_LINKS} from "../../constants/navigation/NavConstants.js";
import {toTopIfHere} from "../../utils/navigation/NavigationUtility.js";
import {container} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import useReleaseVersion from "../../hooks/releases/useReleaseVersion.js";
import {DomeMark} from "../brand/DomeMark.jsx";
import {Wordmark} from "../brand/Wordmark.jsx";

const QUIET = "inline-flex min-h-11 items-center text-[14px] text-dim transition-colors hover:text-text md:min-h-6";

export default function Footer({onShowShortcuts}) {
    const version = useReleaseVersion();
    return (
        <footer className="border-t border-line bg-bg">
            <div className={cn(container(), "py-12 md:py-14")}>
                <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
                    <div className="flex items-center gap-3 text-text">
                        <DomeMark size={32} />
                        <Wordmark className="text-[18px]" />
                    </div>
                    <nav aria-label="Footer">
                        <ul className="grid grid-cols-2 gap-x-8 md:flex">
                            {NAV_LINKS.map(({label, href}) => (
                                <li key={label}>
                                    <a
                                        href={href}
                                        onClick={toTopIfHere}
                                        className="flex min-h-11 items-center text-[16px] font-medium text-text transition-colors hover:text-dim"
                                    >
                                        {label}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </nav>
                </div>

                <div className="mt-8 flex flex-col gap-x-8 gap-y-2 border-t border-line pt-6 text-[14px] text-dim md:flex-row md:items-center">
                    <p>Made solo by Trenton Taylor</p>
                    {version && <p className="tabular-nums">Version {version}</p>}
                    <div className="flex flex-wrap items-center gap-x-8 md:ml-auto">
                        {/* Keyboard shortcuts mean nothing on a touch screen. */}
                        <button
                            type="button"
                            onClick={onShowShortcuts}
                            className={cn(QUIET, "hidden cursor-pointer [@media(hover:hover)]:inline-flex")}
                        >
                            Keyboard Shortcuts
                        </button>
                        {LEGAL_LINKS.map(({label, href}) => (
                            <a key={label} href={href} onClick={toTopIfHere} className={QUIET}>
                                {label}
                            </a>
                        ))}
                    </div>
                </div>
            </div>
        </footer>
    );
}
