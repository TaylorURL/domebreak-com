import {ArrowRight} from "lucide-react";
import {UNITS} from "@game/constants/units/UnitConstants.js";
import GameIcon from "../../../components/icons/GameIcon.jsx";
import {TARGET} from "../../../constants/strikes/StrikeSiteConstants.js";
import {useClockReading} from "../../../hooks/strikes/useStrikeClock.js";
import {stepFrom} from "../../../utils/strikes/StrikeClockUtility.js";
import {STEPS} from "../../../constants/strikes/StrikeStepConstants.js";
import {STRIKE, chanceToStop, clockText} from "../../../utils/strikes/StrikeTimelineUtility.js";
import {cn} from "../../../utils/styles/ClassNameUtility.js";
import {haversine} from "@game/utils/geo/GeodesicUtility.js";

const km = (n) => `${Math.round(n).toLocaleString("en-US")} km`;
const percent = (n) => `${Math.round(n * 100)}%`;
const shotAt = (unit, round) => STRIKE.shots.find((shot) => shot.unit === unit && shot.round === round);
const fromTarget = (shot) => haversine(...shot.at, ...TARGET.at);
const [FIRST, SECOND, THIRD] = STRIKE.rounds;
const LAYERS = STRIKE.batteries.map(({unit}) => unit);
const LAYER_NAMES = {aegis: "Aegis Ashore", thaad: "THAAD", patriot: "Patriot", battery: "SAM Battery"};

function Step({id, title, children, first = false}) {
    const step = STEPS.find((at) => at.id === id);
    const from = stepFrom(step);
    return (
        <section
            data-step={id}
            id={first ? "doctrine" : undefined}
            className="story-column flex min-h-[78svh] flex-col justify-center border-t border-line py-14 max-lg:first:border-t-0 lg:min-h-[max(calc(100svh-var(--header)),620px)] lg:scroll-mt-[var(--header)] scroll-mt-[calc(46svh+var(--header))]"
        >
            <p className="font-mono text-[14px] text-dim">
                {from < 0 ? `${clockText(from)} to impact` : `${clockText(STRIKE.reply.launched)} after impact`}
            </p>
            <h2 className="mt-3 text-section leading-[1.06]">{title}</h2>
            {children}
        </section>
    );
}

const Copy = ({children}) => <p className="mt-4 text-[17px] leading-[1.55] text-dim">{children}</p>;

function UnitLink({icon, page, name, children}) {
    return (
        <a
            href={`#/wiki/${page}`}
            className="group mt-7 flex items-center gap-4 border-y border-line py-3.5 transition-colors duration-[var(--dur-fast)] hover:border-line-2"
        >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-cyan/60 text-cyan">
                <GameIcon name={icon} size={24} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block font-display text-[17px] font-semibold leading-tight">{name}</span>
                <span className="mt-1 block text-[14px] leading-snug text-dim">{children}</span>
            </span>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold text-dim transition-colors group-hover:text-text">
                Wiki
                <ArrowRight size={14} aria-hidden />
            </span>
        </a>
    );
}

function Launch() {
    return (
        <Step id="launch" title="Two silos fire on Denver" first>
            <Copy>
                A reconnaissance satellite is overhead and sees both launches at once. The farther missile has{" "}
                {km(FIRST.km)} to cover. That is all the time you get.
            </Copy>
            <table className="mt-7 w-full border-collapse text-left">
                <thead>
                    <tr className="border-b border-line-2 font-display text-[14px] text-faint">
                        <th className="pb-2 font-semibold">Missile</th>
                        <th className="pb-2 text-right font-semibold">Distance</th>
                        <th className="pb-2 text-right font-semibold">Speed</th>
                        <th className="pb-2 text-right font-semibold">Flight</th>
                    </tr>
                </thead>
                <tbody className="font-mono text-[14px] tabular-nums">
                    {STRIKE.rounds.map((round) => (
                        <tr key={round.id} className="border-b border-line">
                            <th scope="row" className="py-2.5 font-normal text-[#ff8b83]">
                                {round.id}
                            </th>
                            <td className="py-2.5 text-right">{km(round.km)}</td>
                            <td className="py-2.5 text-right">{round.speed} km/s</td>
                            <td className="py-2.5 text-right">{clockText(round.flight)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <UnitLink icon="reconsat" page="sensors" name={UNITS.reconsat.label}>
                Sees {km(STRIKE.satellite.km)} around itself as it orbits
            </UnitLink>
        </Step>
    );
}

function Track() {
    const longest = Math.max(...STRIKE.batteries.map(({reach}) => reach));
    return (
        <Step id="track" title="Radar gives every battery longer arms">
            <Copy>
                A battery alone defends its own backyard. Put it inside a radar's {km(STRIKE.radar.km)} and it fires on
                what the radar sees, {STRIKE.radar.boost} times farther out.
            </Copy>
            <dl className="mt-7 border-t border-line">
                {STRIKE.batteries.map(({unit, reach}) => (
                    <div
                        key={unit}
                        className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-2 border-b border-line py-2.5"
                    >
                        <dt className="font-display text-[16px] font-semibold">{LAYER_NAMES[unit]}</dt>
                        <dd className="contents">
                            <span className="font-mono text-[14px] tabular-nums">
                                <span className="text-dim">{UNITS[unit].range.toLocaleString("en-US")}</span>
                                <span className="px-1.5 text-faint">to</span>
                                {km(reach)}
                            </span>
                            <span aria-hidden className="relative col-span-2 h-[5px]">
                                <span
                                    className="absolute inset-y-0 left-0 border border-cyan/60"
                                    style={{width: `${(reach / longest) * 100}%`}}
                                />
                                <span
                                    className="absolute inset-y-0 left-0 bg-cyan"
                                    style={{width: `${(UNITS[unit].range / longest) * 100}%`}}
                                />
                            </span>
                        </dd>
                    </div>
                ))}
            </dl>
            <UnitLink icon="radar" page="sensors" name={UNITS.radar.label}>
                One radar links every battery it can see
            </UnitLink>
        </Step>
    );
}

// Follows the clock while its own step is on screen; anywhere else it shows the step finished.
function usePassed(clock, step) {
    const {time, step: at} = useClockReading(clock);
    return at === step ? time : Infinity;
}

function Aegis({clock}) {
    const now = usePassed(clock, "aegis");
    const hit = shotAt("aegis", FIRST.id);
    const miss = shotAt("aegis", SECOND.id);
    const log = [
        [hit.fired, `Fires at ${FIRST.id}`],
        [hit.ended, `Stops it ${km(fromTarget(hit))} from ${TARGET.name}`, true],
        [miss.fired, `Reloaded. Fires at ${SECOND.id}`],
        [miss.ended, "Misses"],
    ];
    return (
        <Step id="aegis" title="Aegis takes the first shot">
            <Copy>
                It reaches farthest, so it fires first: {percent(chanceToStop("aegis"))} to stop an ICBM, then{" "}
                {UNITS.aegis.reload} seconds to reload. The second missile is already in range.
            </Copy>
            <ol className="mt-7 border-l border-line-2">
                {log.map(([time, words, good]) => (
                    <li key={words} className="relative flex gap-5 py-2.5 pl-6">
                        <span
                            aria-hidden
                            className={cn(
                                "absolute -left-[4.5px] top-[18px] h-2 w-2 border border-cyan",
                                now >= time && (good ? "bg-cyan" : "border-text bg-text"),
                                now < time && "bg-bg",
                            )}
                        />
                        <span className="w-10 shrink-0 font-mono text-[14px] leading-6 text-dim tabular-nums">
                            {clockText(time)}
                        </span>
                        <span
                            className={cn(
                                "text-[16px] leading-6 transition-colors duration-[var(--dur)]",
                                now < time ? "text-faint" : good ? "text-cyan" : "text-text",
                            )}
                        >
                            {words}
                        </span>
                    </li>
                ))}
            </ol>
            <UnitLink icon="aegis" page="defense" name={UNITS.aegis.label}>
                Reaches {km(STRIKE.batteries[0].reach)} on a radar link
            </UnitLink>
        </Step>
    );
}

function Thaad() {
    return (
        <Step id="thaad" title="What one layer misses, the next one meets">
            <Copy>
                THAAD stops the second ICBM {km(fromTarget(shotAt("thaad", SECOND.id)))} out. Each kind of battery gets
                one shot at each missile, so depth is what saves a city.
            </Copy>
            <table className="mt-7 w-full border-collapse text-left">
                <caption className="sr-only">Chance that each layer stops a missile</caption>
                <thead>
                    <tr className="border-b border-line-2 font-display text-[14px] text-faint">
                        <th className="pb-2 font-semibold">Chance to stop</th>
                        <th className="pb-2 text-right font-semibold">ICBM</th>
                        <th className="pb-2 text-right font-semibold">Hypersonic</th>
                    </tr>
                </thead>
                <tbody>
                    {LAYERS.map((unit) => (
                        <tr key={unit} className={cn("border-b border-line", unit === "thaad" && "bg-panel-solid")}>
                            <th scope="row" className="py-2.5 font-display text-[16px] font-semibold">
                                <span className="flex items-center gap-3">
                                    <GameIcon name={unit} size={18} className="text-cyan" />
                                    {LAYER_NAMES[unit]}
                                </span>
                            </th>
                            <td className="py-2.5 text-right font-mono text-[14px] tabular-nums">
                                {percent(chanceToStop(unit))}
                            </td>
                            <td className="py-2.5 pr-1 text-right font-mono text-[14px] tabular-nums text-dim">
                                {percent(chanceToStop(unit, THIRD.evasion))}
                            </td>
                        </tr>
                    ))}
                    <tr className="font-semibold">
                        <th scope="row" className="py-3 font-display text-[16px] font-semibold">
                            All four
                        </th>
                        <td className="py-3 text-right font-mono text-[15px] tabular-nums">
                            {((1 - STRIKE.slipPast.ballistic) * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 pr-1 text-right font-mono text-[15px] tabular-nums">
                            {percent(1 - STRIKE.slipPast.hypersonic)}
                        </td>
                    </tr>
                </tbody>
            </table>
            <UnitLink icon="thaad" page="defense" name={UNITS.thaad.label}>
                Cannot fire on anything closer than {km(UNITS.thaad.minRange)}
            </UnitLink>
        </Step>
    );
}

function Impact({clock}) {
    const left = usePassed(clock, "impact") < 0 ? STRIKE.cityHp : STRIKE.cityLeft;
    const minutes = Math.round(STRIKE.rebuildSec / 60);
    return (
        <Step id="impact" title="Then one gets through">
            <Copy>
                The hypersonic missile left {Math.round(THIRD.flight)} seconds ago, flies at {THIRD.speed} km/s and
                dodges. All four layers fire. All four miss.
            </Copy>
            <div className="mt-8">
                <div className="flex items-end justify-between">
                    <span className="font-display text-[17px] font-semibold">{TARGET.name}</span>
                    <span className="font-mono text-[34px] leading-none tabular-nums">
                        {left}
                        <span className="text-[17px] text-dim"> / {STRIKE.cityHp}</span>
                    </span>
                </div>
                <div aria-hidden className="mt-3 flex h-4 gap-[2px]">
                    {Array.from({length: 50}, (_, i) => (
                        <span
                            key={i}
                            className={cn(
                                "flex-1",
                                "transition-colors duration-[var(--dur-slow)]",
                                (i * STRIKE.cityHp) / 50 < left ? "bg-text" : "bg-red/45",
                            )}
                        />
                    ))}
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-dim">
                    {THIRD.damage} damage. The city needs about {minutes} minutes to rebuild. Either ICBM carried{" "}
                    {FIRST.damage}, enough to erase it.
                </p>
            </div>
            <UnitLink icon="hypersonicbty" page="offense" name={UNITS.hypersonicbty.label}>
                Yours to build as well, with a {km(UNITS.hypersonicbty.range)} reach
            </UnitLink>
        </Step>
    );
}

function Reply() {
    const {reply} = STRIKE;
    return (
        <Step id="reply" title="Now it is your turn">
            <Copy>
                A silo in North Dakota answers the one that fired first. The rival has {Math.round(reply.flight)}{" "}
                seconds and a shield of its own.
            </Copy>
            <dl className="mt-7 grid grid-cols-2 border-t border-line">
                {[
                    ["Distance", km(reply.km)],
                    ["Flight", clockText(reply.flight)],
                    ["Damage", reply.damage],
                    ["Reload", `${UNITS.silo.reload} s`],
                ].map(([name, value]) => (
                    <div key={name} className="border-b border-line py-3.5 odd:border-r odd:pr-4 even:pl-4">
                        <dt className="font-display text-[14px] font-semibold text-faint">{name}</dt>
                        <dd className="mt-1 font-mono text-[22px] leading-none tabular-nums">{value}</dd>
                    </div>
                ))}
            </dl>
            <UnitLink icon="silo" page="offense" name={UNITS.silo.label}>
                Reaches anywhere on Earth, with four warheads to choose from
            </UnitLink>
            <p className="mt-6 text-[13px] leading-relaxed text-faint">
                Times are game time at 1× speed. Every range, speed and chance here is the one the game uses.
            </p>
        </Step>
    );
}

export default function AttackSteps({clock}) {
    return (
        <div className="lg:col-start-1 lg:row-start-2">
            <Launch />
            <Track />
            <Aegis clock={clock} />
            <Thaad />
            <Impact clock={clock} />
            <Reply />
        </div>
    );
}
