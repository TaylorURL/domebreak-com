import {useState} from "react";
import {menuButton} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {fmtMonthYear, fmtPlaytimeHours, winRatePct} from "../../utils/formatting/FormatUtility.js";

// The marketing site. In the desktop app, target="_blank" is handed off to the
// system browser by main.cjs's setWindowOpenHandler (shell.openExternal).
const WEBSITE_URL = "https://domebreak.com";

export default function StartMenuView({
    onNew,
    onContinue,
    onLoad,
    onSettings,
    onPlay,
    canContinue,
    profile,
    stats,
    onSignOut,
    onlineCount,
    updateAvailable,
    latestVersion,
    onUpdate,
}) {
    // Single Player and Multiplayer open sub-panels. Which one is open stays here; App never
    // needs to know.
    const [section, setSection] = useState(null); // null | "single" | "multi"
    const since = fmtMonthYear(profile?.created_at);
    const total = stats?.total_matches ?? 0;
    const winRate = winRatePct(stats);
    const hours = fmtPlaytimeHours(stats);
    return (
        // Everything sits in a slim column on the left, so the planet and the war on it stay uncovered.
        <div className="absolute inset-0 z-10 block overflow-hidden p-0">
            <div className="absolute inset-y-0 left-0 w-[620px] max-w-full -z-1 bg-[linear-gradient(90deg,rgba(4,6,11,0.92)_0%,rgba(4,6,11,0.74)_50%,rgba(4,6,11,0)_100%)]" />
            <aside className="absolute top-0 left-0 bottom-0 w-[440px] max-w-[84vw] flex flex-col pt-[46px] pr-10 pb-[26px] pl-10 text-left pointer-events-none animate-[dbRailIn_520ms_var(--ease-out-db)_both] motion-reduce:animate-none">
                <div className="mb-[34px]">
                    <div className="flex items-center gap-2 mb-4 text-[12px] font-medium text-faint">
                        <span className="db-led db-led-ok" />
                        System Online
                    </div>
                    <h1 className="font-bold text-[46px] tracking-[0.01em] leading-none text-text [font-stretch:114%]">
                        DOMEBREAK
                    </h1>
                    <p className="text-dim text-[15px] mt-3 mb-0">Global missile command</p>
                </div>
                <nav className="flex flex-col gap-2 w-full mx-0 mb-[22px] pointer-events-auto">
                    {updateAvailable && (
                        <button
                            className={cn(menuButton({variant: "primary"}), "text-left flex items-center gap-2")}
                            onClick={onUpdate}
                            aria-label={
                                latestVersion
                                    ? `Install the DomeBreak v${latestVersion} update`
                                    : "Install the latest DomeBreak update"
                            }
                        >
                            <span className="db-led motion-safe:animate-[dbBlink_2.4s_var(--ease-io)_infinite]" />
                            {latestVersion ? `Update to v${latestVersion}` : "Update Available"}
                        </button>
                    )}
                    {section === null && (
                        <>
                            <button
                                className={cn(menuButton({variant: "primary"}), "text-left")}
                                onClick={() => setSection("multi")}
                            >
                                Multiplayer
                            </button>
                            <button className={cn(menuButton(), "text-left")} onClick={() => setSection("single")}>
                                Single Player
                            </button>
                            <button className={cn(menuButton(), "text-left")} onClick={onSettings}>
                                Settings
                            </button>
                        </>
                    )}
                    {section === "multi" && (
                        <>
                            <div className={menuButton({variant: "section"})}>Multiplayer</div>
                            <button className={cn(menuButton({variant: "primary"}), "text-left")} onClick={onPlay}>
                                Play
                            </button>
                            <div
                                className="flex items-center gap-2 px-1 py-0.5 text-[12px] font-medium text-faint"
                                aria-label={
                                    onlineCount != null
                                        ? `${onlineCount} commanders online`
                                        : "Commanders online, connecting"
                                }
                            >
                                <span className={cn("db-led", onlineCount != null ? "db-led-ok" : "db-led-warn")} />
                                {onlineCount != null ? (
                                    <span>
                                        <span className="font-mono tabular-nums">{onlineCount}</span> Online
                                    </span>
                                ) : (
                                    "Connecting…"
                                )}
                            </div>
                            <button
                                className={cn(menuButton({variant: "back"}), "text-left")}
                                onClick={() => setSection(null)}
                            >
                                Back
                            </button>
                        </>
                    )}
                    {section === "single" && (
                        <>
                            <div className={menuButton({variant: "section"})}>Single Player</div>
                            {canContinue && (
                                <button
                                    className={cn(menuButton({variant: "primary"}), "text-left")}
                                    onClick={onContinue}
                                >
                                    Continue
                                </button>
                            )}
                            <button className={cn(menuButton(), "text-left")} onClick={onNew}>
                                New Game
                            </button>
                            <button className={cn(menuButton(), "text-left")} onClick={onLoad}>
                                Load Game
                            </button>
                            <button
                                className={cn(menuButton({variant: "back"}), "text-left")}
                                onClick={() => setSection(null)}
                            >
                                Back
                            </button>
                        </>
                    )}
                </nav>
                <div className="mt-auto w-full pointer-events-auto pt-4 border-t border-line text-left">
                    <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0">
                            <b className="block font-semibold text-[15px] leading-tight text-text truncate">
                                {profile?.username || "—"}
                            </b>
                            <span className="block text-dim text-[12px] mt-[2px]">
                                {profile ? `Commander since ${since || "—"}` : "—"}
                            </span>
                        </span>
                        <button
                            className="flex-none text-[12px] font-medium text-dim bg-transparent border border-line-2 rounded-sm px-[10px] h-7 transition-colors hover:text-danger hover:border-danger"
                            onClick={onSignOut}
                            aria-label="Sign out of commander account"
                        >
                            Sign Out
                        </button>
                    </div>
                    <div
                        className="grid grid-cols-4 mt-4 text-[12px] leading-none text-dim [&_b]:block [&_b]:mb-[6px] [&_b]:text-[17px] [&_b]:font-semibold [&_b]:tabular-nums [&_b]:text-text"
                        role="group"
                        aria-label="Career record"
                    >
                        <span
                            title="Wins and losses"
                            aria-label={stats ? `${stats.wins} wins, ${stats.losses} losses` : "Record unavailable"}
                        >
                            <b>{stats ? `${stats.wins}–${stats.losses}` : "—"}</b>Won–Lost
                        </span>
                        <span
                            title="Total matches played"
                            aria-label={stats ? `${total} matches played` : "Matches unavailable"}
                        >
                            <b>{stats ? total : "—"}</b>Matches
                        </span>
                        <span
                            title="Win rate"
                            aria-label={stats ? `${winRate} percent win rate` : "Win rate unavailable"}
                        >
                            <b>{stats ? `${winRate}%` : "—"}</b>Win Rate
                        </span>
                        <span
                            title="Total time in command"
                            aria-label={hours != null ? `${hours} hours playtime` : "Playtime unavailable"}
                        >
                            <b>{hours != null ? `${hours}h` : "—"}</b>Playtime
                        </span>
                    </div>
                </div>
                <div className="mt-6 flex items-center gap-3 text-[12px] pointer-events-auto text-faint">
                    <span className="font-mono tabular-nums">v{__APP_VERSION__}</span>
                    <a
                        href={WEBSITE_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="text-faint underline underline-offset-2 transition-colors hover:text-text"
                        aria-label="Open the DomeBreak website"
                    >
                        domebreak.com
                    </a>
                </div>
            </aside>
        </div>
    );
}
