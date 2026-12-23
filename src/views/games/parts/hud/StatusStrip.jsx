import {useEffect, useRef, useState} from "react";
import {
    gdpOf,
    incomeOf,
    industryCapOf,
    industryCountOf,
    industryOutputOf,
    industryPendingOf,
    leadershipStatus,
    netIncomeOf,
    populationOf,
    populationTrendOf,
    stabilityBreakdown,
    stabilityStatus,
    upkeepOf,
} from "../../../../models/worlds/World.js";
import {GAME_SPEEDS} from "../../../../constants/games/GameConstants.js";
import {keyLabel, resolveKeys} from "../../../../utils/keybindings/KeybindingUtility.js";
import {fmtGdp, fmtNet, fmtPop} from "../../../../utils/formatting/FormatUtility.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import Flag from "../../../../components/icons/Flag.jsx";
import Icon from "../../../../components/icons/Icon.jsx";
import NationFlags from "./NationFlags.jsx";
import PopTrend from "../../../../components/stats/PopTrend.jsx";
import HUDTooltip, {HudFloat} from "./HUDTooltip.jsx";
import {popoverCard, segment, segmentItem} from "../../../../constants/styles/VariantConstants.js";
import {gameDate} from "../../../../utils/formatting/GameClockUtility.js";

// The speed segment's label: the multiplier as the rules define it.
const speedLabel = (s) => `${s}×`;

// The desktop platform, from electron/Preload.cjs, or null in a browser, where no window
// controls sit over the page.
const SHELL = typeof window === "undefined" ? null : (window.dbShell?.platform ?? null);

// Whether the desktop window is full screen, where the OS hides its window buttons. Always
// false in a browser.
function useFullScreen() {
    const [on, setOn] = useState(false);
    useEffect(() => {
        const shell = window.dbShell;
        if (!shell?.onFullScreen) return;
        let live = true;
        shell.isFullScreen().then((v) => live && setOn(!!v));
        const off = shell.onFullScreen((v) => setOn(!!v));
        return () => {
            live = false;
            off();
        };
    }, []);
    return on;
}

// A leadership picture in one word, for the vitals bar's read-out.
function leadWord(lead) {
    if (!lead) return "";
    if (lead.mode === "shelter") return "Evacuating";
    if (lead.exposed && lead.atWar) return "Exposed";
    if (lead.inTransit > 0) return "Evacuating";
    if (lead.sheltered > 0) return "Sheltered";
    return "Secure";
}

const CELL =
    "relative flex flex-col justify-center gap-[4px] px-[14px] max-[1199px]:px-[10px] border-l border-line first:border-l-0";

// One stat cell: the figure over its name, with how fast it changes beside the name.
function Stat({icon, value, label, delta, score, className, children, ...rest}) {
    return (
        <div className={cn(CELL, className)} {...rest}>
            <div
                className={cn(
                    "flex items-center gap-[7px] h-[21px] font-display font-semibold tabular-nums leading-none whitespace-nowrap text-text",
                    score ? "text-[22px]" : "text-[17px]",
                )}
            >
                <Icon name={icon} size={score ? 17 : 15} className={score ? "text-accent-hi" : "text-faint"} />
                {value}
            </div>
            <div className="flex items-center gap-[6px] text-[12px] leading-none text-faint whitespace-nowrap">
                {label}
                {delta && <span className="font-mono text-[12px] text-dim max-[1199px]:hidden">{delta}</span>}
            </div>
            {children}
        </div>
    );
}

// One vitals bar: a figure and its name over a track. `warn` turns the figure and the fill red, which is the
// cluster's only alarm.
function Gauge({label, read, frac, warn, className, children, ...rest}) {
    return (
        <div className={cn(CELL, "w-[142px] max-[1199px]:w-[124px]", className)} {...rest}>
            <div className="flex items-baseline justify-between gap-2 text-[12px] leading-none text-faint">
                <span>{label}</span>
                <b className={cn("font-mono text-[13px] font-semibold", warn ? "text-red" : "text-text")}>{read}</b>
            </div>
            <div
                className="h-[6px] bg-line rounded-[1px] overflow-hidden"
                role="progressbar"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(frac * 100)}
            >
                <i
                    className={cn(
                        "block h-full transition-[width] duration-300 ease-out-db",
                        warn ? "bg-red" : "bg-accent",
                    )}
                    style={{width: `${Math.max(0, Math.min(1, frac)) * 100}%`}}
                />
            </div>
            {children}
        </div>
    );
}

// A hover breakdown under its cell. It renders on <body>, since inside the strip the
// alert stack below would cover it.
function Breakdown({anchor, title, read, children}) {
    return (
        <HudFloat
            anchor={anchor}
            side="bottom"
            align="center"
            className={cn(popoverCard(), "w-[248px] text-left cursor-default")}
        >
            <header className="flex items-center justify-between gap-3 px-[13px] py-[8px]">
                <span>{title}</span>
                <span className="font-mono text-[12px] font-semibold tabular-nums text-text">{read}</span>
            </header>
            <div className="px-[13px] pt-[9px] pb-[11px] flex flex-col gap-[6px] text-[12px]">{children}</div>
        </HudFloat>
    );
}

// One row inside a breakdown: a name on the left, a mono figure on the right.
function Line({label, detail, value, tone}) {
    return (
        <div className="flex items-start justify-between gap-3">
            <span className="flex flex-col min-w-0">
                <span className={cn("truncate", tone === "danger" ? "text-red" : "text-dim")}>{label}</span>
                {detail && <span className="text-[12px] text-faint">{detail}</span>}
            </span>
            <b className={cn("flex-none font-mono tabular-nums", tone === "danger" ? "text-danger" : "text-text")}>
                {value}
            </b>
        </div>
    );
}

const PLATE = "db-hud-panel pointer-events-auto [-webkit-app-region:drag]";

// The top of the screen in three plates: the player's nation, their resources over the date and speed, and the
// other powers. On desktop the plates are the window's drag area, so their controls opt out of dragging, and
// the outer two leave room for the window buttons that electron/main.cjs places.
export default function StatusStrip({
    world,
    api,
    myNation,
    mySlot,
    keys,
    online,
    meBadge,
    onOpenCountry,
    onOpenPlayers,
}) {
    const K = resolveKeys(keys);
    const fullScreen = useFullScreen();
    const [info, setInfo] = useState(null); // "gdp" | "lead" | "stab" | null
    // The cells each breakdown drops from.
    const gdpRef = useRef(null);
    const leadRef = useRef(null);
    const stabRef = useRef(null);

    const net = myNation ? netIncomeOf(world, myNation.slot) : 0;
    const income = myNation ? incomeOf(world, myNation.slot) : 0;
    const upkeep = myNation ? upkeepOf(world, myNation.slot) : 0;
    const pop = myNation ? populationOf(world, myNation.slot) : 0;
    const popRate = myNation ? populationTrendOf(world, myNation.slot) : 0;
    const gdp = myNation ? gdpOf(world, myNation.slot) : 0;
    const indOut = myNation ? industryOutputOf(world, myNation.slot) : 0;
    const indUsed = myNation ? industryCountOf(world, mySlot) + industryPendingOf(world, mySlot) : 0;
    const indCap = myNation ? industryCapOf(world, mySlot) : 0;
    const lead = myNation ? leadershipStatus(world, myNation.slot) : null;
    const stab = myNation ? stabilityStatus(world, myNation.slot) : null;
    const stabInfo = myNation ? stabilityBreakdown(world, myNation.slot) : null;
    const powers = world.nations.filter((n) => n.alive && n.active !== false).length;
    const mine = world.cities.filter((c) => c.slot === mySlot);
    const held = mine.filter((c) => c.alive).length;
    const {date, time} = gameDate(world.time);
    const leadExposed = !!lead && lead.exposed && lead.atWar;

    const windowed = SHELL && !fullScreen;
    // Read at render, which the running match does many times a second.
    const wide = typeof window !== "undefined" && window.innerWidth >= 1600;
    const narrow = typeof window !== "undefined" && window.innerWidth < 1200;

    return (
        <div className="relative w-full h-[104px] pointer-events-none" aria-label="National status">
            <div
                title={myNation ? `${myNation.name}, ${held} of ${mine.length} territories` : undefined}
                className={cn(
                    PLATE,
                    "absolute top-4 left-4 h-[46px] max-w-[300px] max-[1439px]:max-w-[256px] flex items-center gap-3 px-3 pr-5 max-[1199px]:pr-3",
                    windowed && SHELL === "darwin" && "left-[88px] max-[1439px]:max-w-[220px]",
                )}
            >
                {myNation?.iso && <Flag iso={myNation.iso} className="w-[36px] h-[24px] flex-none rounded-[2px]" />}
                <div className="min-w-0 max-[1199px]:hidden">
                    <b className="block font-display text-[15px] font-semibold leading-[18px] truncate">
                        {myNation?.name || "Command"}
                    </b>
                    <small className="block text-[12px] leading-[14px] text-dim truncate">
                        {held} of {mine.length} territories
                    </small>
                </div>
            </div>

            <div
                className={cn(
                    "absolute top-4 left-1/2 -translate-x-1/2 flex flex-col items-center",
                    windowed && SHELL === "win32" && "max-[1199px]:-ml-12",
                )}
            >
                <div className={cn(PLATE, "flex items-stretch h-[54px]")}>
                    <Stat
                        score
                        icon="star"
                        value={Math.floor(myNation?.points ?? 0).toLocaleString()}
                        label="Points"
                        delta={`${fmtNet(net, 1)}/s`}
                    />
                    <Stat
                        ref={gdpRef}
                        icon="coin"
                        value={fmtGdp(gdp)}
                        label="GDP"
                        className="cursor-help [-webkit-app-region:no-drag]"
                        onMouseEnter={() => setInfo("gdp")}
                        onMouseLeave={() => setInfo(null)}
                    >
                        {info === "gdp" && (
                            <Breakdown anchor={gdpRef} title="Gross Domestic Product" read={fmtGdp(gdp)}>
                                <Line label="Income" value={`+${income.toFixed(1)}/s`} />
                                <Line label="Upkeep" value={`−${upkeep.toFixed(1)}/s`} />
                                <Line label="Net" value={`${fmtNet(net, 1)}/s`} tone={net < 0 ? "danger" : undefined} />
                                <Line
                                    label="Industry Output"
                                    detail={`${indUsed} of ${indCap} slots in use`}
                                    value={`+${indOut.toFixed(1)}/s`}
                                />
                            </Breakdown>
                        )}
                    </Stat>
                    <Stat
                        icon="factory"
                        value={
                            <>
                                {indUsed} <span className="text-[12px] text-faint">/ {indCap}</span>
                            </>
                        }
                        label="Industry"
                        delta={indOut > 0 ? `+${indOut.toFixed(1)}/s` : "idle"}
                    />
                    <Stat
                        icon="people"
                        value={fmtPop(pop)}
                        label="Population"
                        delta={
                            <PopTrend
                                rate={popRate}
                                base={pop}
                                label
                                className="text-[12px] [-webkit-app-region:no-drag]"
                            />
                        }
                        className="max-[1439px]:hidden"
                    />
                    <Stat
                        icon="map"
                        value={<span aria-live="polite">{powers}</span>}
                        label="Powers"
                        className="max-[1599px]:hidden"
                    />
                    {lead && (
                        <Gauge
                            ref={leadRef}
                            label="Leadership"
                            read={
                                leadExposed ? "Exposed" : leadWord(lead) === "Secure" ? `${lead.pct}%` : leadWord(lead)
                            }
                            frac={leadExposed ? 1 : lead.pct / 100}
                            warn={leadExposed}
                            className="cursor-help [-webkit-app-region:no-drag]"
                            onMouseEnter={() => setInfo("lead")}
                            onMouseLeave={() => setInfo(null)}
                        >
                            {info === "lead" && (
                                <Breakdown anchor={leadRef} title="National Leadership" read={`${lead.pct}%`}>
                                    <div className="text-[12px] text-faint">
                                        {lead.total - lead.lost} of {lead.total} tokens intact
                                    </div>
                                    {lead.atCities.map((c) => (
                                        <Line key={c.name} label={c.name} value={c.n} />
                                    ))}
                                    {lead.sheltered > 0 && <Line label="In the Bunker" value={lead.sheltered} />}
                                    {lead.inTransit > 0 && <Line label="In Transit" value={lead.inTransit} />}
                                    {lead.lost > 0 && <Line label="Killed" value={lead.lost} tone="danger" />}
                                    {!lead.atCities.length && !lead.sheltered && !lead.inTransit && !lead.lost && (
                                        <div className="text-faint">No leaders located.</div>
                                    )}
                                </Breakdown>
                            )}
                        </Gauge>
                    )}
                    {stab && (
                        <Gauge
                            ref={stabRef}
                            label="Stability"
                            read={`${stab.pct}%`}
                            frac={stab.pct / 100}
                            className="cursor-help [-webkit-app-region:no-drag]"
                            onMouseEnter={() => setInfo("stab")}
                            onMouseLeave={() => setInfo(null)}
                        >
                            {info === "stab" && stabInfo && (
                                <Breakdown anchor={stabRef} title="National Stability" read={`${stabInfo.pct}%`}>
                                    {stabInfo.factors.length ? (
                                        stabInfo.factors.map((f) => (
                                            <Line
                                                key={f.key}
                                                label={f.label}
                                                detail={f.detail}
                                                value={`−${f.penalty}`}
                                                tone="danger"
                                            />
                                        ))
                                    ) : (
                                        <div className="text-faint">No active pressures. Holding steady.</div>
                                    )}
                                    <div className="mt-[3px] pt-[8px] border-t border-hair">
                                        <Line label="Trending toward" value={`${stabInfo.target}%`} />
                                    </div>
                                </Breakdown>
                            )}
                        </Gauge>
                    )}
                </div>
                <div
                    className={cn(
                        PLATE,
                        "relative -mt-px flex items-center gap-4 h-[34px] pl-4 pr-[5px] rounded-tr-none [border-top-color:var(--panel)]",
                    )}
                >
                    {/* As wide as the widest date, so the speed control beside it never shifts. */}
                    <span className="min-w-[13ch] font-mono text-[14px] font-medium text-dim whitespace-nowrap">
                        <b className="font-semibold text-text">{date.split(",")[0]}</b> · {time}
                    </span>
                    {online ? (
                        <span className="flex items-center gap-[7px] whitespace-nowrap" aria-live="polite">
                            <span className="db-led db-led-ok" aria-hidden="true" />
                            <span className="font-mono text-[12px] font-semibold tabular-nums text-dim">
                                {world.startsIn > 0 ? `Battle begins in ${world.startsIn}s` : "Live · 1×"}
                            </span>
                        </span>
                    ) : (
                        <span
                            className={cn(segment(), "[-webkit-app-region:no-drag]")}
                            role="group"
                            aria-label="Game speed"
                        >
                            <HUDTooltip label="Pause" hint={keyLabel(K.pause)} side="bottom">
                                <button
                                    type="button"
                                    className={cn(segmentItem({on: world.paused}), "min-w-[36px]")}
                                    onClick={world.paused ? api.play : api.pause}
                                    aria-pressed={world.paused}
                                    aria-label="Pause"
                                >
                                    <Icon name="pause" size={13} />
                                </button>
                            </HUDTooltip>
                            {GAME_SPEEDS.map((s) => (
                                <button
                                    type="button"
                                    key={s}
                                    className={cn(
                                        segmentItem({on: !world.paused && world.speed === s}),
                                        "min-w-[36px] tabular-nums",
                                    )}
                                    aria-pressed={!world.paused && world.speed === s}
                                    onClick={() => api.setSpeed(s)}
                                >
                                    {speedLabel(s)}
                                </button>
                            ))}
                        </span>
                    )}
                </div>
            </div>

            <div
                className={cn(
                    PLATE,
                    "absolute top-4 right-4 h-[46px] flex items-stretch",
                    windowed && SHELL === "win32" && "right-[156px]",
                )}
            >
                <NationFlags
                    world={world}
                    myNation={myNation}
                    max={(windowed && SHELL === "win32") || narrow ? 3 : wide ? 8 : online ? 4 : 5}
                    onOpenCountry={onOpenCountry}
                    onOpenAll={onOpenPlayers}
                />
                {online && meBadge && (
                    <div className="flex items-center px-1 border-l border-line [-webkit-app-region:no-drag]">
                        {meBadge}
                    </div>
                )}
            </div>
        </div>
    );
}
