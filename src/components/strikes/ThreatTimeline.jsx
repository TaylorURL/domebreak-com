// Every strike in flight on one clock: marks slide left toward now, the inbound over the outbound. A click flies
// to the target. With `quiet` it folds to one line.
import {useEffect, useLayoutEffect, useRef, useState} from "react";
import {HORIZON_SEC, timelinePosition} from "../../utils/strikes/StrikeUtility.js";
import {seatStrikes} from "../../utils/strikes/TimelineSeatUtility.js";
import {plural} from "../../utils/formatting/FormatUtility.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {useDisclosure} from "../../hooks/disclosures/useDisclosure.js";
import Icon from "../icons/Icon.jsx";

const TICKS = [5, 10, 20, 30, 45, 60, 90, HORIZON_SEC];
const ROW_PX = 23;
const TAG_PX = {inbound: 208, outbound: 156};
// Wide enough for "Last Known Position" and a count.
const UNSEEN_TAG_PX = 204;
const MORE_PX = 104;
const FOCUS = "focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]";

// What stands between an inbound strike and its target, in the fewest words.
function Answer({g}) {
    if (g.interceptors > 0) return <span className="text-cyan">{g.interceptors} rising</span>;
    if (g.batteries > 0) return <span className="text-dim">{g.batteries} in range</span>;
    return <span className="text-red">No cover</span>;
}

// Seconds, name, count and, inbound, the answer: the same words on a tag and in the full list.
function StrikeText({g, inbound, name}) {
    return (
        <>
            <b
                className={cn(
                    "flex-none min-w-[3ch] font-mono font-semibold tabular-nums",
                    inbound ? "text-[#ff9a92]" : "text-[#a9c4ff]",
                )}
            >
                {Math.ceil(g.eta)}s
            </b>
            <span className="min-w-0 truncate leading-[20px] font-cond font-semibold text-text">{name}</span>
            {g.ids.length > 1 && <span className="flex-none font-mono text-[12px] text-dim">×{g.ids.length}</span>}
            {inbound && (
                <span className="flex-none ml-auto font-cond text-[12px] font-medium">
                    <Answer g={g} />
                </span>
            )}
        </>
    );
}

function helpFor(g, name) {
    const sec = Math.ceil(g.eta);
    return `${name}${g.ids.length > 1 ? ` ×${g.ids.length}` : ""}, ${sec} ${plural(sec, "second")} to impact`;
}

// Every strike on one lane, listed over the timeline, for when there are more than it has room for.
function StrikeList({lane, groups, below, nameOf, onFocus, onClose}) {
    const ref = useRef(null);
    useEffect(() => {
        const onDown = (e) => {
            if (!ref.current?.contains(e.target) && !e.target.closest?.("[data-strike-more]")) onClose();
        };
        const onKey = (e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            onClose();
        };
        window.addEventListener("pointerdown", onDown, true);
        window.addEventListener("keydown", onKey, true);
        return () => {
            window.removeEventListener("pointerdown", onDown, true);
            window.removeEventListener("keydown", onKey, true);
        };
    }, [onClose]);
    const inbound = lane === "inbound";
    return (
        <div
            ref={ref}
            className={cn(
                "db-scroll absolute right-0 z-40 w-[300px] max-h-[min(300px,40vh)] overflow-y-auto bg-panel-solid border border-line",
                below ? "top-full" : "bottom-full",
            )}
            role="list"
            aria-label={`All ${lane} strikes`}
        >
            {groups.map((g) => {
                const name = nameOf(g);
                return (
                    <button
                        type="button"
                        role="listitem"
                        key={g.key}
                        aria-label={`Fly to ${helpFor(g, name)}`}
                        onClick={() => {
                            onFocus({lng: g.lng, lat: g.lat});
                            onClose();
                        }}
                        className={cn(
                            "flex items-center gap-2 w-full h-[28px] px-3 border-l-2 border-b border-b-line text-left text-[13px] whitespace-nowrap hover:bg-bg-2",
                            FOCUS,
                            inbound ? "border-l-red" : "border-l-accent",
                        )}
                    >
                        <StrikeText g={g} inbound={inbound} name={name} />
                    </button>
                );
            })}
        </div>
    );
}

function Lane({lane, groups, width, nameOf, onFocus, onMore}) {
    const rowsRef = useRef(new Map());
    const inbound = lane === "inbound";
    const {seated, rest} =
        width > 0
            ? seatStrikes(groups, {
                  span: width - TAG_PX.inbound,
                  width: width - 4,
                  widthOf: (g) => (g.unseen ? UNSEEN_TAG_PX : TAG_PX[lane]),
                  morePx: MORE_PX,
                  rowOf: rowsRef.current,
              })
            : {seated: [], rest: []};
    return (
        <div
            className="relative flex-1 border-t border-line"
            role="list"
            aria-label={`${inbound ? "Inbound" : "Outbound"} strikes`}
        >
            {/* The true moment of each tag that had to move aside. */}
            {seated.map(
                ({g, at, x}) =>
                    Math.abs(at - x) > 3 && (
                        <i
                            key={g.key}
                            className={cn(
                                "absolute left-0 inset-y-0 w-[2px] opacity-60",
                                inbound ? "bg-red" : "bg-accent",
                            )}
                            style={{transform: `translateX(${at.toFixed(1)}px)`}}
                            aria-hidden="true"
                        />
                    ),
            )}
            {seated.map(({g, x, w, row}) => {
                const name = nameOf(g);
                const help = helpFor(g, name);
                return (
                    <button
                        type="button"
                        role="listitem"
                        key={g.key}
                        title={help}
                        aria-label={`Fly to ${help}`}
                        onClick={() => onFocus({lng: g.lng, lat: g.lat})}
                        style={{
                            transform: `translate(${x.toFixed(1)}px, ${row * ROW_PX + 1}px)`,
                            width: w,
                            height: ROW_PX - 1,
                        }}
                        className={cn(
                            "absolute left-0 top-0 z-1 flex items-center gap-2 px-2 border-l-2 text-left text-[13px] leading-none whitespace-nowrap overflow-hidden",
                            FOCUS,
                            inbound
                                ? "border-red bg-[#23171c] hover:bg-[#33201f]"
                                : "border-accent bg-[#111d33] hover:bg-[#182947]",
                        )}
                    >
                        <StrikeText g={g} inbound={inbound} name={name} />
                    </button>
                );
            })}
            {rest.length > 0 && (
                <button
                    type="button"
                    data-strike-more
                    className={cn(
                        "absolute right-0 bottom-0 z-1 flex items-center justify-center gap-[6px] font-cond text-[13px] font-semibold text-text bg-bg-2 border-l border-t border-line hover:bg-accent-soft",
                        FOCUS,
                    )}
                    style={{width: MORE_PX, height: ROW_PX}}
                    onClick={() => onMore(lane)}
                    aria-label={`${rest.length} more ${lane} ${plural(rest.length, "target")}. List them all`}
                >
                    and {rest.length} more
                    <Icon name="chevron-down" size={13} className="rotate-180" />
                </button>
            )}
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

export default function ThreatTimeline({inbound, outbound, nameOf, onFocus, title = "Time to Impact", quiet = false}) {
    const trackRef = useRef(null);
    const [width, setWidth] = useState(0);
    const more = useDisclosure(false);
    const [moreLane, setMoreLane] = useState("inbound");
    const [below, setBelow] = useState(false);
    useLayoutEffect(() => {
        const el = trackRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => setWidth(el.clientWidth));
        ro.observe(el);
        return () => ro.disconnect();
    }, [quiet]);

    if (quiet)
        return (
            <section
                className="flex items-center gap-4 h-[var(--time)] px-3 bg-panel border-t border-line pointer-events-auto font-cond text-[13px] leading-none"
                aria-label="Threat timeline"
            >
                <b className="font-semibold text-dim">{title}</b>
                <span className="text-faint">Nothing inbound, nothing in flight</span>
            </section>
        );

    const span = width - TAG_PX.inbound;
    const lanes = {inbound, outbound};
    const openMore = (lane) => {
        if (more.open && lane === moreLane) return more.hide();
        setMoreLane(lane);
        // A timeline moved to the top of the screen opens its list downward.
        setBelow(trackRef.current.getBoundingClientRect().top < window.innerHeight / 2);
        more.show();
    };
    const lane = (id) => (
        <Lane lane={id} groups={lanes[id]} width={width} nameOf={nameOf} onFocus={onFocus} onMore={openMore} />
    );

    return (
        <section
            className="relative flex h-[var(--time)] bg-panel border-t border-line pointer-events-auto"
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
                {lane("inbound")}
                {lane("outbound")}
                <i className="absolute left-0 inset-y-0 w-[2px] bg-text" aria-hidden="true" />
            </div>
            {more.open && (
                <StrikeList
                    lane={moreLane}
                    groups={lanes[moreLane]}
                    below={below}
                    nameOf={nameOf}
                    onFocus={onFocus}
                    onClose={more.hide}
                />
            )}
        </section>
    );
}
