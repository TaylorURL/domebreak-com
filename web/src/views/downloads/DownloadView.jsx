import {useEffect, useMemo, useState} from "react";
import Nav from "../../components/layout/Nav.jsx";
import Footer from "../../components/layout/Footer.jsx";
import Reveal from "../../components/landing/Reveal.jsx";
import GameIcon from "../../components/icons/GameIcon.jsx";
import {Eyebrow} from "../../components/brand/Eyebrow.jsx";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {button, chip, panel} from "../../constants/styles/VariantConstants.js";
import FirstLaunch from "../../components/downloads/FirstLaunch.jsx";
import {OLDEST_MACOS, OLDEST_WINDOWS} from "../../constants/releases/RequirementConstants.js";
import useReleaseVersion from "../../hooks/releases/useReleaseVersion.js";

// These links always reach the newest installers: web/vercel.json forwards them to the latest
// GitHub release.
const RELEASE_BASE = "https://download.domebreak.com";

// File names must stay in step with what build-dist.sh and ship-dist.sh emit —
// every release carries the same names.
const PLATFORMS = [
    {
        id: "mac-arm64",
        os: "macOS",
        icon: "carrier",
        note: OLDEST_MACOS,
        arch: "Apple Silicon",
        sub: "M1 and newer",
        file: "DomeBreak-mac-arm64.dmg",
    },
    {
        id: "mac-x64",
        os: "macOS",
        icon: "carrier",
        note: OLDEST_MACOS,
        arch: "Intel",
        sub: "64-bit",
        file: "DomeBreak-mac-x64.dmg",
    },
    {
        id: "win-x64",
        os: "Windows",
        icon: "factory",
        note: OLDEST_WINDOWS,
        arch: "x64",
        sub: "64-bit, most PCs",
        file: "DomeBreak-win-x64.exe",
    },
    {
        id: "win-arm64",
        os: "Windows",
        icon: "factory",
        note: OLDEST_WINDOWS,
        arch: "ARM64",
        sub: "Windows on ARM",
        file: "DomeBreak-win-arm64.exe",
    },
];

// Guesses the visitor's installer in the browser, not at build time. Without a known CPU
// it picks Apple Silicon on Mac and x64 on PC.
function useVisitorPlatform() {
    const [id, setId] = useState(null);

    useEffect(() => {
        let live = true;

        (async () => {
            const data = navigator.userAgentData;
            const name = String(data?.platform || navigator.platform || navigator.userAgent || "");
            const mac = /mac/i.test(name);
            if (!mac && !/win/i.test(name)) return;

            // null where the engine will not say, so the two families fall back
            // in opposite directions without either one guessing from silence.
            let arm = null;
            try {
                const high = await data?.getHighEntropyValues?.(["architecture"]);
                if (high?.architecture) arm = /arm/i.test(high.architecture);
            } catch {
                // Asked and refused reads the same as never having asked.
            }

            if (!live) return;
            if (mac) setId(arm === false ? "mac-x64" : "mac-arm64");
            else setId(arm === true ? "win-arm64" : "win-x64");
        })();

        return () => {
            live = false;
        };
    }, []);

    return id;
}

function PlatformCard({platform, version, mine}) {
    return (
        <article className={cn(panel(), "flex h-full flex-col gap-3.5 bg-bg-2 p-6", mine && "border-line-2")}>
            <span className="flex h-14 w-14 shrink-0 items-center justify-center border border-line text-dim">
                <GameIcon name={platform.icon} size={30} />
            </span>

            <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-text">
                    {platform.os}
                    <span className="mt-1 block text-[15px] font-normal leading-[20px] text-dim">{platform.arch}</span>
                </h2>
            </div>

            <p className="text-[14px] leading-[18px] text-faint">
                {platform.sub} · {platform.note}
            </p>

            {version && <span className={cn(chip({tone: "subtle"}), "w-fit")}>v{version}</span>}

            <div className="mt-auto border-t border-hair pt-3.5">
                <a
                    href={`${RELEASE_BASE}/${platform.file}`}
                    // Screen readers also hear the OS and file details.
                    aria-label={`Download DomeBreak for ${platform.os} on ${platform.arch}: ${platform.sub}`}
                    // Only the visitor's own installer is blue, so it's clear which to pick.
                    className={cn(button({variant: mine ? "primary" : "default", size: "lg"}), "w-full")}
                >
                    Get {platform.arch}
                </a>
            </div>
        </article>
    );
}

export default function DownloadView({onSignIn, onShowShortcuts}) {
    const version = useReleaseVersion();
    const mine = useVisitorPlatform();

    useEffect(() => {
        window.scrollTo({top: 0, behavior: "auto"});
    }, []);

    // The visitor's own installer leads, the rest of its family follows it, and
    // the other family keeps its declared order behind them.
    const ordered = useMemo(() => {
        const self = PLATFORMS.find((p) => p.id === mine);
        if (!self) return PLATFORMS;
        return [
            self,
            ...PLATFORMS.filter((p) => p.id !== self.id && p.os === self.os),
            ...PLATFORMS.filter((p) => p.os !== self.os),
        ];
    }, [mine]);

    return (
        <div className="relative min-h-dvh bg-bg text-text">
            <Nav onSignIn={onSignIn} />

            <main>
                <section className="relative overflow-hidden pt-28 pb-14 sm:pt-32 sm:pb-16">
                    <div aria-hidden className="pointer-events-none absolute inset-0 db-grid" />
                    <div aria-hidden className="pointer-events-none absolute inset-0 db-vignette" />
                    <div className="relative mx-auto max-w-[1280px] px-5 sm:px-8">
                        <Reveal>
                            <Eyebrow>Download</Eyebrow>
                            <h1 className="mt-5 max-w-3xl text-[clamp(2rem,5vw,3.6rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-text">
                                Get <span className="text-dim">DomeBreak</span>
                                {version ? ` v${version}` : ""}
                            </h1>
                            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-dim">
                                Free to play. Pick your platform: installers are served straight from the DomeBreak
                                server. See First Launch below the first time you open the game.
                            </p>
                        </Reveal>
                    </div>
                </section>

                <div className="mx-auto max-w-[1280px] px-5 pb-24 sm:px-8">
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
                        {ordered.map((p, i) => (
                            <Reveal key={p.id} delay={Math.min(i * 0.06, 0.24)} className="relative h-full">
                                <PlatformCard platform={p} version={version} mine={p.id === mine} />
                            </Reveal>
                        ))}
                    </div>

                    <div className="mt-14">
                        <FirstLaunch />
                    </div>

                    <p className="mt-10 text-center text-[14px] text-faint">
                        All versions ·{" "}
                        <a
                            href="https://download.domebreak.com/"
                            className="text-dim underline decoration-hair underline-offset-4 transition-colors hover:text-text"
                        >
                            download.domebreak.com
                        </a>
                    </p>
                </div>
            </main>

            <Footer onShowShortcuts={onShowShortcuts} />
        </div>
    );
}
