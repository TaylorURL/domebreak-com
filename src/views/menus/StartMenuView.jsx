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
        // Command rail: all menu chrome lives in a slim left-anchored console so the
        // live attract war owns the center of the globe, uncovered.
        <div className="absolute inset-0 z-10 block overflow-hidden p-0">
            <div className="absolute inset-0 -z-1 bg-[radial-gradient(ellipse_120%_100%_at_66%_46%,transparent_46%,rgba(4,7,12,0.35)_84%,rgba(4,7,12,0.6)_100%)]" />
            <aside
                className="absolute top-0 left-0 bottom-0 w-[404px] max-w-[84vw] flex flex-col pt-[44px] pr-[46px] pb-[26px] pl-10 text-left pointer-events-none animate-[dbRailIn_520ms_var(--ease-out-db)_both] motion-reduce:animate-none
                before:content-[''] before:absolute before:inset-0 before:-z-1 before:bg-[linear-gradient(90deg,rgba(0,0,0,0.88)_0%,rgba(0,0,0,0.64)_52%,rgba(0,0,0,0)_100%)] before:[mask-image:linear-gradient(90deg,#000_58%,transparent_100%)]"
            >
                <div className="mb-8">
                    <div className="flex items-center gap-2 mb-4 text-[13px] font-medium text-dim">
                        <span className="db-led db-led-ok" />
                        System Online
                    </div>
                    <h1 className="font-display font-bold text-[72px] tracking-[0.02em] leading-[62px] text-text">
                        DOME
                        <span className="block text-accent-hi">BREAK</span>
                    </h1>
                    <p className="text-text text-[18px] mt-4 mb-0">Global missile command</p>
                </div>
                <nav className="flex flex-col gap-[9px] w-full mx-0 mb-[22px] pointer-events-auto">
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
                <div className="relative w-full m-0 pointer-events-auto px-5 pt-4 pb-[14px] db-cut border border-line bg-panel-2 text-left">
                    <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-semibold text-[18px] text-text">
                            {profile?.username || "—"}
                        </span>
                        <button
                            className="text-[12px] font-medium text-faint bg-transparent border border-line rounded px-2 py-[3px] transition-colors hover:text-danger hover:border-danger"
                            onClick={onSignOut}
                            aria-label="Sign out of commander account"
                        >
                            Sign Out
                        </button>
                    </div>
                    <div className="text-dim text-[13px]">{profile ? `Commander since ${since || "—"}` : "—"}</div>
                    <div
                        className="grid grid-cols-5 mt-3 pt-3 border-t border-line text-[12px] leading-[14px] text-dim [&_b]:block [&_b]:font-mono [&_b]:text-[17px] [&_b]:leading-[20px] [&_b]:font-semibold [&_b]:text-text"
                        role="group"
                        aria-label="Career record"
                    >
                        <span title="Wins" aria-label={stats ? `${stats.wins} wins` : "Wins unavailable"}>
                            <b>{stats ? stats.wins : "—"}</b> Wins
                        </span>
                        <span title="Losses" aria-label={stats ? `${stats.losses} losses` : "Losses unavailable"}>
                            <b>{stats ? stats.losses : "—"}</b> Losses
                        </span>
                        <span
                            title="Total matches played"
                            aria-label={stats ? `${total} matches played` : "Matches unavailable"}
                        >
                            <b>{stats ? total : "—"}</b> Matches
                        </span>
                        <span
                            title="Win rate"
                            aria-label={stats ? `${winRate} percent win rate` : "Win rate unavailable"}
                        >
                            <b>{stats ? `${winRate}%` : "—"}</b> Win Rate
                        </span>
                        <span
                            title="Total time in command"
                            aria-label={hours != null ? `${hours} hours playtime` : "Playtime unavailable"}
                        >
                            <b>{hours != null ? `${hours}h` : "—"}</b> Playtime
                        </span>
                    </div>
                </div>
                <div className="mt-auto mb-0 flex items-center gap-3 text-[12px] pointer-events-auto text-faint">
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
