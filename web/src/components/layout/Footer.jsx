import {Keyboard} from "lucide-react";
import {NAV_LINKS} from "../../constants/navigation/NavLinkConstants.js";
import {Wordmark} from "../brand/Wordmark.jsx";
import DomeMark from "../brand/DomeMark.jsx";
import NavLink from "./NavLink.jsx";
import useReleaseVersion from "../../hooks/releases/useReleaseVersion.js";

const LINKS = [
    ...NAV_LINKS,
    {label: "Privacy", href: "#/privacy", route: "privacy"},
    {label: "Terms", href: "#/terms", route: "terms"},
];

export default function Footer({onShowShortcuts}) {
    const version = useReleaseVersion();
    return (
        <footer className="border-t border-line bg-bg">
            <div className="mx-auto w-[min(1240px,100%-40px)] py-10 lg:w-[min(1240px,100%-64px)] lg:py-12">
                <div className="flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <DomeMark className="h-[20px] text-text" />
                            <Wordmark className="text-[19px]" />
                        </div>
                        <p className="mt-2 text-[14px] text-dim">Global Missile Command</p>
                    </div>
                    <nav aria-label="Footer" className="-mx-3 grid grid-cols-3 sm:flex sm:flex-wrap">
                        {LINKS.map((link) => (
                            <NavLink key={link.route} link={link} className="db-nav-link" />
                        ))}
                    </nav>
                </div>

                {/* No copyright line, since the shared TaylorURL bar below already has one. */}
                <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-5 text-[14px] text-faint">
                    <p>
                        Made solo by Trenton Taylor
                        {version && <span className="ml-4 tabular-nums">{`v${version}`}</span>}
                    </p>
                    {/* A phone has no keys to press. */}
                    <button
                        type="button"
                        onClick={onShowShortcuts}
                        className="hidden cursor-pointer items-center gap-2 text-dim hover:text-text pointer-fine:flex"
                    >
                        <Keyboard size={15} />
                        Keyboard Shortcuts
                    </button>
                </div>
            </div>
        </footer>
    );
}
