// The top of the command column: who the player is and the figures the war turns on. It never moves, so the
// eye learns where each number sits.
import {useRef, useState} from "react";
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
import {fmtGdp, fmtNet, fmtPop} from "../../../../utils/formatting/FormatUtility.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import Flag from "../../../../components/icons/Flag.jsx";
import PopTrend from "../../../../components/stats/PopTrend.jsx";
import {HudFloat} from "./HUDTooltip.jsx";
import {popoverCard} from "../../../../constants/styles/VariantConstants.js";
import {useWindowInsets} from "../../../../hooks/windows/useWindowInsets.js";

// A leadership picture in one word, for the vitals bar's read-out.
function leadWord(lead) {
    if (!lead) return "";
    if (lead.mode === "shelter") return "Evacuating";
    if (lead.exposed && lead.atWar) return "Exposed";
    if (lead.inTransit > 0) return "Evacuating";
    if (lead.sheltered > 0) return "Sheltered";
    return "Secure";
}

// In a short window an open tab squeezes the figures: each cell keeps its label and number and drops the rest.
const CELL =
    "relative min-w-0 px-3 py-2 [@media(max-height:800px)]:group-data-[tight]/sum:py-[5px] border-l border-t border-line";
const TIGHT_HIDE = "[@media(max-height:800px)]:group-data-[tight]/sum:hidden";

// One figure: its label, the number, and how it is moving.
function Stat({label, value, delta, lead, children, className, ...rest}) {
    return (
        <div className={cn(CELL, className)} {...rest}>
            <div className="text-[12px] leading-none text-faint">{label}</div>
            <div
                className={cn(
                    "mt-[6px] [@media(max-height:800px)]:group-data-[tight]/sum:mt-[3px] font-mono font-semibold tabular-nums leading-none truncate",
                    lead ? "text-[20px] text-accent-hi" : "text-[16px] leading-[20px] text-text",
                )}
            >
                {value}
            </div>
            <div
                className={cn("mt-[4px] font-mono text-[12px] leading-none tabular-nums text-dim truncate", TIGHT_HIDE)}
            >
                {delta}
            </div>
            {children}
        </div>
    );
}

// A percentage with its track. `warn` turns both red.
function Gauge({label, read, frac, warn, children, ...rest}) {
    return (
        <div className={cn(CELL, "cursor-help")} {...rest}>
            <div className="text-[12px] leading-none text-faint">{label}</div>
            <b
                className={cn(
                    "block mt-[6px] [@media(max-height:800px)]:group-data-[tight]/sum:mt-[4px] font-mono text-[13px] font-semibold leading-none tabular-nums truncate",
                    warn ? "text-red" : "text-text",
                )}
            >
                {read}
            </b>
            <div
                className={cn("h-[3px] mt-[7px] bg-line", TIGHT_HIDE)}
                role="progressbar"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(frac * 100)}
            >
                <i
                    className={cn("block h-full", warn ? "bg-red" : "bg-accent")}
                    style={{width: `${Math.max(0, Math.min(1, frac)) * 100}%`}}
                />
            </div>
            {children}
        </div>
    );
}

// A hover breakdown level with its cell, to the right of the column so the tabs stay clear.
function Breakdown({anchor, beside, title, read, children}) {
    return (
        <HudFloat
            anchor={anchor}
            beside={beside}
            side="right"
            align="start"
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

// On desktop the name row is part of the window's drag area. With `compact`, a short window drops the
// trends and meters so the open tab has room.
export default function NationSummary({world, myNation, mySlot, compact}) {
    const inset = useWindowInsets();
    const [info, setInfo] = useState(null); // "gdp" | "lead" | "stab" | null
    const gdpRef = useRef(null);
    const leadRef = useRef(null);
    const stabRef = useRef(null);
    const columnRef = useRef(null);
    if (!myNation) return null;

    const slot = myNation.slot;
    const net = netIncomeOf(world, slot);
    const income = incomeOf(world, slot);
    const upkeep = upkeepOf(world, slot);
    const pop = populationOf(world, slot);
    const gdp = gdpOf(world, slot);
    const indOut = industryOutputOf(world, slot);
    const indUsed = industryCountOf(world, mySlot) + industryPendingOf(world, mySlot);
    const indCap = industryCapOf(world, mySlot);
    const lead = leadershipStatus(world, slot);
    const stab = stabilityStatus(world, slot);
    const stabInfo = info === "stab" ? stabilityBreakdown(world, slot) : null;
    const powers = world.nations.filter((n) => n.alive && n.active !== false).length;
    const mine = world.cities.filter((c) => c.slot === mySlot);
    const held = mine.filter((c) => c.alive).length;
    const exposed = !!lead && lead.exposed && lead.atWar;

    return (
        <section
            ref={columnRef}
            className="group/sum flex-none"
            data-tight={compact || undefined}
            aria-label="National status"
        >
            <div
                className="flex items-center gap-3 h-[var(--top)] px-3 [-webkit-app-region:drag]"
                style={inset.left ? {paddingLeft: inset.left} : undefined}
            >
                {myNation.iso && <Flag iso={myNation.iso} className="w-[30px] h-[20px] flex-none" />}
                <div className="min-w-0">
                    <b className="block font-cond text-[17px] font-semibold leading-[1.15] truncate">{myNation.name}</b>
                    <small className="block text-[12px] leading-[1.2] text-faint truncate">
                        {held} of {mine.length} territories · {powers} powers left
                    </small>
                </div>
            </div>
            <div className="grid grid-cols-3 -ml-px">
                <Stat
                    lead
                    label="Points"
                    value={Math.floor(myNation.points ?? 0).toLocaleString()}
                    delta={`${fmtNet(net, 1)}/s`}
                />
                <Stat
                    ref={gdpRef}
                    label="GDP"
                    value={fmtGdp(gdp)}
                    delta={`Income ${income.toFixed(1)}`}
                    className="cursor-help"
                    onMouseEnter={() => setInfo("gdp")}
                    onMouseLeave={() => setInfo(null)}
                >
                    {info === "gdp" && (
                        <Breakdown beside={columnRef} anchor={gdpRef} title="Gross Domestic Product" read={fmtGdp(gdp)}>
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
                    label="Industry"
                    value={
                        <>
                            {indUsed}
                            <span className="text-[12px] text-faint"> / {indCap}</span>
                        </>
                    }
                    delta={indOut > 0 ? `+${indOut.toFixed(1)}/s` : "Idle"}
                />
            </div>
            <div className="grid grid-cols-3 -ml-px border-b border-line">
                {lead && (
                    <Gauge
                        ref={leadRef}
                        label="Leadership"
                        read={exposed ? "Exposed" : leadWord(lead) === "Secure" ? `${lead.pct}%` : leadWord(lead)}
                        frac={exposed ? 1 : lead.pct / 100}
                        warn={exposed}
                        onMouseEnter={() => setInfo("lead")}
                        onMouseLeave={() => setInfo(null)}
                    >
                        {info === "lead" && (
                            <Breakdown
                                beside={columnRef}
                                anchor={leadRef}
                                title="National Leadership"
                                read={`${lead.pct}%`}
                            >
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
                        onMouseEnter={() => setInfo("stab")}
                        onMouseLeave={() => setInfo(null)}
                    >
                        {info === "stab" && stabInfo && (
                            <Breakdown
                                beside={columnRef}
                                anchor={stabRef}
                                title="National Stability"
                                read={`${stabInfo.pct}%`}
                            >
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
                <div className={CELL}>
                    <div className="text-[12px] leading-none text-faint">Population</div>
                    <div className="flex items-baseline gap-2 mt-[6px] [@media(max-height:800px)]:group-data-[tight]/sum:mt-[4px] font-mono text-[13px] font-semibold leading-none tabular-nums">
                        {fmtPop(pop)}
                        <PopTrend rate={populationTrendOf(world, slot)} base={pop} className="text-[12px]" />
                    </div>
                </div>
            </div>
        </section>
    );
}
