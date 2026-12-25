import UnitIcon from "../../../../components/icons/UnitIcon.jsx";
import Icon from "../../../../components/icons/Icon.jsx";
import Meter from "../../../../components/stats/Meter.jsx";
import {
    hangarCapOf,
    hangarCount,
    PATROL_FIGHTER,
    PATROL_SIZES,
    UNIT_ICON,
    UNITS,
} from "../../../../models/worlds/World.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {fmtPct} from "../../../../utils/formatting/FormatUtility.js";

// Airbase hangar and patrol. Avoid the word "ship" here, since it means naval ships in
// this game.
export default function Hangar({unit, w, myNation, mySlot, api, labelOf, teamColor, flash}) {
    const def = UNITS[unit.type];
    const rotaryPatrol = !!UNITS[PATROL_FIGHTER[unit.type]]?.rotary;
    const craftWord = rotaryPatrol ? "Helo" : "Aircraft";
    const patrolTitle = rotaryPatrol ? "Helicopter Patrol" : "Fighter Patrol";
    const patrolTerm = rotaryPatrol ? "patrol" : "CAP";
    const hasAwacs = hangarCapOf(unit.type, "awacs") > 0;
    const cur = myNation?.prod?.current;
    const curHere = cur?.item?.forBase === unit.id ? cur : null;
    const queuedHere = (myNation?.prod?.queue || []).filter((it) => it.forBase === unit.id);
    return (
        <div className="mt-3">
            <span className="db-kicker">Hangar</span>
            <div className="flex flex-col gap-1">
                {[...new Set(def.wing)].map((at) => {
                    const cap = hangarCapOf(unit.type, at);
                    const stock = unit.hangar?.[at] ?? 0;
                    const airborne = w.units.filter((x) => x.baseId === unit.id && x.type === at && x.hp > 0).length;
                    const total = hangarCount(w, myNation, unit.id, at);
                    const full = total >= cap;
                    return (
                        <div
                            key={at}
                            className="group flex items-center gap-2 py-1.5 px-2 border border-line"
                            title={`${labelOf(at, mySlot)} · ${UNITS[at].cost} pts · ${UNITS[at].buildTime}s${
                                airborne ? ` · ${airborne} airborne` : ""
                            }`}
                        >
                            <UnitIcon name={UNIT_ICON[at]} color={teamColor(mySlot)} size={14} />
                            <span className="flex-1 min-w-0 text-[11.5px] truncate">{labelOf(at, mySlot)}</span>
                            {airborne > 0 && (
                                <span
                                    className="inline-flex items-center gap-0.5 font-mono tabular-nums text-[10px] text-text"
                                    title={`${airborne} airborne`}
                                >
                                    {airborne}
                                    <Icon name="trend-up" size={7} />
                                </span>
                            )}
                            <span className="font-mono tabular-nums text-[11px] text-dim">
                                {stock}/{cap}
                            </span>
                            {!full && (
                                <span
                                    className="inline-flex items-center gap-0.5 font-mono text-[9px] text-faint opacity-60 transition-opacity duration-[140ms] ease-out-db group-hover:opacity-100"
                                    aria-hidden="true"
                                >
                                    <Icon name="shift" size={8} />
                                    ×5
                                </span>
                            )}
                            <button
                                className="w-[22px] h-[22px] grid place-items-center text-sm leading-none text-text bg-transparent border border-line-2 transition-[background,color,border-color] duration-[var(--dur-fast)] ease-out-db enabled:hover:bg-accent-fill enabled:hover:text-accent-ink enabled:hover:border-accent-fill disabled:opacity-35 disabled:cursor-default"
                                disabled={full}
                                aria-label={
                                    full
                                        ? `${labelOf(at, mySlot)} hangar full`
                                        : `Order ${labelOf(at, mySlot)}: ${UNITS[at].cost} points, ${UNITS[at].buildTime}s. Shift-click orders five.`
                                }
                                title={
                                    full
                                        ? "The hangar is at capacity for that type."
                                        : `Order one: ${UNITS[at].cost} pts, ${UNITS[at].buildTime}s on the line. Shift-click for ×5.`
                                }
                                onClick={(e) => {
                                    // Shift-click orders five; capacity/points stop the run early.
                                    let queued = 0,
                                        err = null;
                                    for (let i = 0, n = e.shiftKey ? 5 : 1; i < n; i++) {
                                        const r = api.queueAircraft(unit.id, at);
                                        if (r.error) {
                                            err = r.error;
                                            break;
                                        }
                                        queued++;
                                    }
                                    flash(
                                        queued
                                            ? `${queued > 1 ? `${queued}× ` : ""}${labelOf(at, mySlot)} added to the production queue.`
                                            : err,
                                        queued ? "info" : "err",
                                    );
                                }}
                            >
                                +
                            </button>
                        </div>
                    );
                })}
            </div>

            {(curHere || queuedHere.length > 0) && (
                <div className="mt-2 pt-2 border-t border-hair flex flex-col gap-1.5">
                    {curHere && (
                        <>
                            <div className="flex items-center justify-between text-[11px] text-text">
                                <span>Building {labelOf(curHere.item.type, mySlot)}</span>
                                <b className="font-mono tabular-nums font-semibold">
                                    {fmtPct(curHere.progress, {suffix: true})}
                                </b>
                            </div>
                            <Meter frac={curHere.progress} fillClass="bg-accent" />
                        </>
                    )}
                    {queuedHere.length > 0 && (
                        <div className="flex items-center justify-between gap-3 text-[11px] text-dim">
                            <span>In queue</span>
                            <b className="font-mono font-semibold truncate">
                                {queuedHere.map((it) => labelOf(it.type, mySlot)).join(", ")}
                            </b>
                        </div>
                    )}
                </div>
            )}

            <div className="mt-3">
                <span className="db-kicker">{patrolTitle}</span>
                <p className="mt-0 mb-1.5 text-[11px] text-dim">
                    {(unit.patrolSize || 0) === 0
                        ? "Patrol stood down"
                        : `${unit.patrolSize}-${craftWord.toLowerCase()} ${patrolTerm}`}
                    {hasAwacs && <>{` · AWACS ${unit.awacsPatrol ? "on" : "off"}`}</>}
                </p>
                <div className="flex gap-1.5">
                    {PATROL_SIZES.map((n) => (
                        <button
                            key={n}
                            className={cn("db-ibtn sm flex-1 min-w-0 font-mono", (unit.patrolSize || 0) === n && "on")}
                            aria-pressed={(unit.patrolSize || 0) === n}
                            aria-label={
                                n === 0
                                    ? "Stand patrol down"
                                    : `Keep a ${n}-${craftWord.toLowerCase()} patrol on station`
                            }
                            title={
                                n === 0 ? "Stand the patrol down." : `Keep ${n} ${craftWord.toLowerCase()}s on station.`
                            }
                            onClick={() => api.setPatrolSize(unit.id, n)}
                        >
                            {n === 0 ? "Off" : `×${n}`}
                        </button>
                    ))}
                </div>
                {hasAwacs && (
                    <button
                        className={cn("db-ibtn w-full mt-1.5", unit.awacsPatrol && "on")}
                        aria-pressed={!!unit.awacsPatrol}
                        disabled={
                            !unit.awacsPatrol &&
                            (unit.hangar?.awacs ?? 0) === 0 &&
                            w.units.filter((x) => x.baseId === unit.id && x.type === "awacs" && x.hp > 0).length === 0
                        }
                        title={
                            (unit.hangar?.awacs ?? 0) === 0
                                ? "No AWACS available. Order one above."
                                : "A wide surveillance orbit over the base."
                        }
                        onClick={() => api.setAwacsPatrol(unit.id)}
                    >
                        {unit.awacsPatrol ? "AWACS Patrol · On" : "AWACS Patrol · Off"}
                    </button>
                )}
            </div>
        </div>
    );
}
