// Every strike in flight on one clock: marks slide left toward now, the inbound over the outbound. A click flies
// to the target.
import {useLayoutEffect, useRef, useState} from "react";
import {HORIZON_SEC, timelinePosition} from "../../utils/strikes/StrikeUtility.js";
import {plural} from "../../utils/formatting/FormatUtility.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import Icon from "../icons/Icon.jsx";

const TICKS = [5, 10, 20, 30, 45, 60, 90, HORIZON_SEC];
const ROWS = 2;
const ROW_PX = 23;
const TAG_PX = {inbound: 216, outbound: 164};

// Puts each group on the first row with room, soonest first, and keeps it on the row it already had while that
// row is free. A group with no room keeps only its stem.
function seat(groups, span, tagPx, last) {
    const ends = Array(ROWS).fill(-Infinity);
    return groups.map((g) => {
        const x = timelinePosition(g.eta) * span;
        const was = last.get(g.key);
        const order = was == null || was < 0 ? [0, 1] : [was, 1 - was];
        const row = order.find((r) => ends[r] <= x) ?? -1;
        if (row >= 0) ends[row] = x + tagPx + 6;
        last.set(g.key, row);
        return {g, x, row};
    });
}

// What stands between an inbound strike and its target, in the fewest words.
function Answer({g}) {
    if (g.interceptors > 0) return <span className="text-cyan">{g.interceptors} rising</span>;
    if (g.batteries > 0) return <span className="text-dim">{g.batteries} in range</span>;
    return <span className="text-red">No cover</span>;
}

function Lane({lane, groups, width, nameOf, onFocus}) {
    const rowsRef = useRef(new Map());
    const inbound = lane === "inbound";
    const seats = width > 0 ? seat(groups, width - TAG_PX.inbound, TAG_PX[lane], rowsRef.current) : [];
    return (
        <div
            className="relative flex-1 border-t border-line"
            role="list"
            aria-label={`${inbound ? "Inbound" : "Outbound"} strikes`}
        >
            {seats.map(({g, x, row}) => {
                const sec = Math.ceil(g.eta);
                const name = nameOf(g);
                const many = g.ids.length > 1 ? ` ×${g.ids.length}` : "";
                const help = `${name}${many}, ${sec} ${plural(sec, "second")} to impact`;
                return (
                    <button
                        type="button"
                        role="listitem"
                        key={g.key}
                        title={help}
                        aria-label={`Fly to ${help}`}
                        onClick={() => onFocus({lng: g.lng, lat: g.lat})}
                        style={{
                            transform: `translate(${x.toFixed(1)}px, ${Math.max(row, 0) * ROW_PX + 1}px)`,
                            width: row < 0 ? 5 : TAG_PX[lane],
                            height: row < 0 ? ROWS * ROW_PX : ROW_PX - 1,
                        }}
                        className={cn(
                            "absolute left-0 top-0 flex items-center gap-2 border-l-2 text-left text-[13px] leading-none whitespace-nowrap overflow-hidden focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]",
                            inbound ? "border-red" : "border-accent",
                            row < 0
                                ? "z-0 opacity-60"
                                : inbound
                                  ? "z-1 px-2 bg-[#23171c] hover:bg-[#33201f]"
                                  : "z-1 px-2 bg-[#111d33] hover:bg-[#182947]",
                        )}
                    >
                        {row >= 0 && (
                            <>
                                <b
                                    className={cn(
                                        "flex-none min-w-[3ch] font-mono font-semibold tabular-nums",
                                        inbound ? "text-[#ff9a92]" : "text-[#a9c4ff]",
                                    )}
                                >
                                    {sec}s
                                </b>
                                <span className="min-w-0 truncate leading-[20px] font-cond font-semibold text-text">
                                    {name}
                                </span>
                                {many && (
                                    <span className="flex-none font-mono text-[12px] text-dim">{many.trim()}</span>
                                )}
                                {inbound && (
                                    <span className="flex-none ml-auto font-cond text-[12px] font-medium">
                                        <Answer g={g} />
                                    </span>
                                )}
                            </>
                        )}
                    </button>
                );
            })}
        </div>
    );
}

// The lane's name and how many missiles are on it.
function LaneHead({lane, groups}) {
    const n = groups.reduce((sum, g) => sum + g.ids.length, 0);
    const inbound = lane === "inbound";
    return (
        <div className="flex-1 flex items-center gap-3 px-3 border-t border-line">
            <Icon
                name={inbound ? "alert" : "target"}
                size={18}
                className={n === 0 ? "text-faint" : inbound ? "text-red" : "text-accent-hi"}
            />
            <div className="min-w-0 leading-none">
                <b className="font-cond text-[14px] font-semibold">{inbound ? "Inbound" : "Outbound"}</b>
                <div className="mt-[2px] text-[12px] leading-[16px] text-dim truncate">
                    {n === 0
                        ? inbound
                            ? "Nothing on your sensors"
                            : "No strikes in flight"
                        : `${n} ${plural(n, "missile")} at ${groups.length} ${plural(groups.length, "target")}`}
                </div>
            </div>
            {n > 0 && (
                <span
                    className={cn(
                        "ml-auto font-mono text-[20px] font-semibold tabular-nums leading-none",
                        inbound ? "text-red" : "text-accent-hi",
                    )}
                >
                    {Math.ceil(groups[0].eta)}s
                </span>
            )}
        </div>
    );
}

export default function ThreatTimeline({inbound, outbound, nameOf, onFocus, title = "Time to Impact"}) {
    const trackRef = useRef(null);
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        const el = trackRef.current;
        const ro = new ResizeObserver(() => setWidth(el.clientWidth));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    const span = width - TAG_PX.inbound;

    return (
        <section
            className="flex h-[var(--time)] bg-panel border-t border-line pointer-events-auto"
            aria-label="Threat timeline"
        >
            <div className="flex-none flex flex-col w-[var(--col)] border-r border-line">
                <div className="flex items-center h-[18px] px-3 font-cond text-[12px] font-semibold leading-none text-dim">
                    <span className="truncate leading-[16px]">{title}</span>
                </div>
                <LaneHead lane="inbound" groups={inbound} />
                <LaneHead lane="outbound" groups={outbound} />
            </div>
            <div ref={trackRef} className="relative flex-1 min-w-0 flex flex-col overflow-hidden">
                <div className="relative h-[18px]" aria-hidden="true">
                    {width > 0 && (
                        <>
                            <span className="absolute left-[6px] top-[3px] font-cond text-[12px] font-semibold leading-none text-text">
                                Now
                            </span>
                            {TICKS.map((t) => (
                                <span
                                    key={t}
                                    className="absolute top-0 h-[var(--time)] border-l border-line pl-[5px] pt-[3px] font-mono text-[12px] leading-none tabular-nums text-faint"
                                    style={{left: timelinePosition(t) * span}}
                                >
                                    {t}s{t === HORIZON_SEC && "+"}
                                </span>
                            ))}
                        </>
                    )}
                </div>
                <Lane lane="inbound" groups={inbound} width={width} nameOf={nameOf} onFocus={onFocus} />
                <Lane lane="outbound" groups={outbound} width={width} nameOf={nameOf} onFocus={onFocus} />
                <i className="absolute left-0 inset-y-0 w-[2px] bg-text" aria-hidden="true" />
            </div>
        </section>
    );
}
