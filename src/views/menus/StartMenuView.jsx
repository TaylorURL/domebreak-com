import {useState} from "react";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {fmtMonthYear, fmtPlaytimeHours, winRatePct} from "../../utils/formatting/FormatUtility.js";
import Icon from "../../components/icons/Icon.jsx";

// The marketing site. In the desktop app, target="_blank" is handed off to the
// system browser by main.cjs's setWindowOpenHandler (shell.openExternal).
const WEBSITE_URL = "https://domebreak.com";

const ROW =
    "flex items-center justify-between gap-4 w-full h-[62px] px-9 border-t border-line text-left font-cond text-[22px] font-semibold leading-none transition-[color,background-color] duration-[var(--dur-fast)] ease-out-db focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--text)]";

// One line of the menu, edge to edge. The primary one is the way most players go next.
function MenuRow({primary, onClick, children, ...rest}) {
    return (
        <button
            type="button"
            className={cn(
                ROW,
                primary
                    ? "bg-accent-fill border-accent-fill text-accent-ink hover:bg-accent-fill-hi"
                    : "text-text hover:bg-[#141e2b]",
            )}
            onClick={onClick}
            {...rest}
        >
            <span className="truncate leading-[1.3]">{children}</span>
            <Icon
                name="chevron-down"
                size={18}
                className={cn("flex-none -rotate-90", primary ? "text-accent-ink" : "text-faint")}
            />
        </button>
    );
}

// The heading of an open submenu, which also goes back.
function BackRow({title, onBack}) {
    return (
        <div className="flex items-center justify-between h-[62px] px-9 border-t border-line">
            <span className="font-cond text-[15px] font-semibold text-dim">{title}</span>
            <button
                type="button"
                className="h-8 -mr-2 px-2 font-cond text-[15px] font-semibold text-dim transition-colors duration-[var(--dur-fast)] hover:text-text"
                onClick={onBack}
            >
                Back
            </button>
        </div>
    );
}

function Record({label, value, help}) {
    return (
        <div className="min-w-0" title={help} aria-label={help}>
            <b className="block font-mono text-[16px] font-semibold leading-none tabular-nums text-text">{value}</b>
            <span className="block mt-[6px] text-[12px] leading-none text-faint">{label}</span>
        </div>
    );
}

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
        <div className="absolute inset-0 z-10 overflow-hidden pointer-events-none">
            <aside className="absolute inset-y-0 left-0 w-[var(--menu)] max-w-full flex flex-col bg-panel border-r border-line text-left pointer-events-auto overflow-y-auto db-scroll">
                <div className="flex-none px-9 pt-[64px] pb-[52px] [@media(max-height:800px)]:pt-[44px] [@media(max-height:800px)]:pb-[34px]">
                    <h1 className="m-0 font-semibold text-[52px] tracking-[0.08em] leading-[50px] text-dim">
                        DOME
                        <span className="block text-text">BREAK</span>
                    </h1>
                    <p className="text-dim text-[15px] mt-4 mb-0">Global missile command</p>
                </div>
                <nav className="flex-none flex flex-col border-b border-line" aria-label="Main menu">
                    {updateAvailable && (
                        <MenuRow
                            primary
                            onClick={onUpdate}
                            aria-label={
                                latestVersion
                                    ? `Install the DomeBreak v${latestVersion} update`
                                    : "Install the latest DomeBreak update"
                            }
                        >
                            {latestVersion ? `Update to v${latestVersion}` : "Update Available"}
                        </MenuRow>
                    )}
                    {section === null && (
                        <>
                            <MenuRow primary={!updateAvailable} onClick={() => setSection("multi")}>
                                Multiplayer
                            </MenuRow>
                            <MenuRow onClick={() => setSection("single")}>Single Player</MenuRow>
                            <MenuRow onClick={onSettings}>Settings</MenuRow>
                        </>
                    )}
                    {section === "multi" && (
                        <>
                            <BackRow title="Multiplayer" onBack={() => setSection(null)} />
                            <MenuRow primary onClick={onPlay}>
                                Play
                            </MenuRow>
                            <div
                                className="flex items-center gap-2 h-[44px] px-9 border-t border-line text-[13px] text-dim"
                                aria-label={
                                    onlineCount != null
                                        ? `${onlineCount} commanders online`
                                        : "Commanders online, connecting"
                                }
                            >
                                <span className={cn("db-led", onlineCount != null ? "db-led-ok" : "db-led-warn")} />
                                {onlineCount != null ? (
                                    <span>
                                        <span className="font-mono font-semibold tabular-nums text-text">
                                            {onlineCount}
                                        </span>{" "}
                                        Online
                                    </span>
                                ) : (
                                    "Connecting…"
                                )}
                            </div>
                        </>
                    )}
                    {section === "single" && (
                        <>
                            <BackRow title="Single Player" onBack={() => setSection(null)} />
                            {canContinue && (
                                <MenuRow primary onClick={onContinue}>
                                    Continue
                                </MenuRow>
                            )}
                            <MenuRow primary={!canContinue} onClick={onNew}>
                                New Game
                            </MenuRow>
                            <MenuRow onClick={onLoad}>Load Game</MenuRow>
                        </>
                    )}
                </nav>
                <section className="flex-none mt-auto px-9 pt-6 pb-5" aria-label="Commander">
                    <div className="flex items-center justify-between gap-3">
                        <b className="min-w-0 truncate font-cond text-[19px] font-semibold leading-tight">
                            {profile?.username || "—"}
                        </b>
                        <button
                            type="button"
                            className="flex-none h-8 -mr-2 px-2 font-cond text-[14px] font-semibold text-dim transition-colors duration-[var(--dur-fast)] hover:text-danger"
                            onClick={onSignOut}
                            aria-label="Sign out of commander account"
                        >
                            Sign Out
                        </button>
                    </div>
                    <div className="mt-px text-[13px] text-dim">
                        {profile ? `Commander since ${since || "—"}` : "—"}
                    </div>
                    <div className="grid grid-cols-5 gap-3 mt-5" role="group" aria-label="Career record">
                        <Record
                            label="Wins"
                            value={stats ? stats.wins : "—"}
                            help={stats ? `${stats.wins} wins` : "Wins unavailable"}
                        />
                        <Record
                            label="Losses"
                            value={stats ? stats.losses : "—"}
                            help={stats ? `${stats.losses} losses` : "Losses unavailable"}
                        />
                        <Record
                            label="Matches"
                            value={stats ? total : "—"}
                            help={stats ? `${total} matches played` : "Matches unavailable"}
                        />
                        <Record
                            label="Win Rate"
                            value={stats ? `${winRate}%` : "—"}
                            help={stats ? `${winRate} percent win rate` : "Win rate unavailable"}
                        />
                        <Record
                            label="Playtime"
                            value={hours != null ? `${hours}h` : "—"}
                            help={hours != null ? `${hours} hours playtime` : "Playtime unavailable"}
                        />
                    </div>
                </section>
                <footer className="flex-none flex items-center justify-between h-[46px] px-9 border-t border-line text-[12px] text-faint">
                    <span className="font-mono tabular-nums">v{__APP_VERSION__}</span>
                    <a
                        href={WEBSITE_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="text-dim underline underline-offset-2 transition-colors hover:text-text"
                        aria-label="Open the DomeBreak website"
                    >
                        domebreak.com
                    </a>
                </footer>
            </aside>
        </div>
    );
}
