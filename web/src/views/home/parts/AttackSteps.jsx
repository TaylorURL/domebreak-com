import {ArrowRight} from "lucide-react";
import {UNITS} from "@game/constants/units/UnitConstants.js";
import GameIcon from "../../../components/icons/GameIcon.jsx";
import {TARGET} from "../../../constants/strikes/StrikeSiteConstants.js";
import {useClockReading} from "../../../hooks/strikes/useStrikeClock.js";
import {stepOpens} from "../../../utils/strikes/StrikeClockUtility.js";
import {HERO_STEP, STEPS} from "../../../constants/strikes/StrikeStepConstants.js";
import {STRIKE, chanceToStop, clockText} from "../../../utils/strikes/StrikeTimelineUtility.js";
import {cn} from "../../../utils/styles/ClassNameUtility.js";
import {haversine} from "@game/utils/geo/GeodesicUtility.js";

const km = (n) => `${Math.round(n).toLocaleString("en-US")} km`;
const percent = (n) => `${Math.round(n * 100)}%`;
const shotAt = (unit, round) => STRIKE.shots.find((shot) => shot.unit === unit && shot.round === round);
const fromTarget = (shot) => haversine(...shot.at, ...TARGET.at);
const [FIRST, SECOND, THIRD] = STRIKE.rounds;
// How often a hypersonic missile gets past all four, as one time in this many.
const ODDS = Math.round(1 / STRIKE.slipPast.hypersonic);
const ODDS_WORDS = {7: "seven", 8: "eight", 9: "nine"};
const LAYERS = STRIKE.batteries.map(({unit}) => unit);
const LAYER_NAMES = {aegis: "Aegis Ashore", thaad: "THAAD", patriot: "Patriot", battery: "SAM Battery"};

function Step({clock, id, title, children, first = false, last = false}) {
    const step = STEPS.find((at) => at.id === id);
    const from = stepOpens(step, useClockReading(clock).still);
    return (
        <section
            data-step={id}
            id={first ? "doctrine" : undefined}
            className={cn(
                "story-column scroll-mt-[calc(max(46svh,300px)+var(--header))] border-t border-line max-lg:first:border-t-0 lg:scroll-mt-[var(--header)]",
                last && "lg:min-h-[145svh]",
            )}
        >
            <div
                className={cn(
                    "flex min-h-[78svh] flex-col justify-center py-14 lg:min-h-[max(calc(100svh-var(--header)),620px)] lg:py-10",
                    last && "lg:sticky lg:top-[var(--header)]",
                )}
            >
                <p className="font-mono text-[14px] text-dim">
                    {from < 0 ? `${clockText(from)} to impact` : `${clockText(from)} after impact`}
                </p>
                <h2 className="mt-3 text-section leading-[1.06]">{title}</h2>
                {children}
            </div>
        </section>
    );
}

const Copy = ({children}) => <p className="mt-4 text-pretty text-[17px] leading-[1.55] text-dim">{children}</p>;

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

function Launch({clock}) {
    return (
        <Step clock={clock} id="launch" title="Two silos fire on Denver" first>
            <Copy>
                A reconnaissance satellite is overhead and sees both launches. The farther missile is {km(FIRST.km)}{" "}
                out, {Math.round(FIRST.flight)} seconds away.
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

function Track({clock}) {
    const longest = Math.max(...STRIKE.batteries.map(({reach}) => reach));
    return (
        <Step clock={clock} id="track" title="Radar gives batteries longer arms">
            <Copy>
                Each battery has a short reach of its own. Put it within {km(STRIKE.radar.km)} of a radar and it reaches{" "}
                {STRIKE.radar.boost} times farther.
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
                Links every battery within {km(STRIKE.radar.km)}
            </UnitLink>
        </Step>
    );
}

// The clock for text that fills in as things happen. Before the story starts, everything reads as finished.
function useStoryTime(clock) {
    const {time, step} = useClockReading(clock);
    return step === HERO_STEP.id ? Infinity : time;
}

function Aegis({clock}) {
    const now = useStoryTime(clock);
    const hit = shotAt("aegis", FIRST.id);
    const miss = shotAt("aegis", SECOND.id);
    const log = [
        [hit.fired, `Fires at ${FIRST.id}`],
        [hit.ended, `Stops it ${km(fromTarget(hit))} from ${TARGET.name}`, true],
        [miss.fired, `Reloaded. Fires at ${SECOND.id}`],
        [miss.ended, "Misses"],
    ];
    return (
        <Step clock={clock} id="aegis" title="Aegis takes the first shot">
            <Copy>
                It reaches farthest of the four, so it fires first: {percent(chanceToStop("aegis"))} to stop an ICBM,
                then {UNITS.aegis.reload} seconds to reload. The second missile is already in range.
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

function Thaad({clock}) {
    return (
        <Step clock={clock} id="thaad" title="What one layer misses, the next can stop">
            <Copy>
                THAAD stops the second ICBM {km(fromTarget(shotAt("thaad", SECOND.id)))} out. Each kind of battery gets
                one shot at each missile, so four kinds means four chances.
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
    const now = useStoryTime(clock);
    const hit = now >= THIRD.lands;
    const left = hit ? STRIKE.cityLeft : STRIKE.cityHp;
    const minutes = Math.round(STRIKE.rebuildSec / 60);
    const shots = LAYERS.map((unit) => shotAt(unit, THIRD.id));
    const seen = (time) => (
        <td className={cn("py-2 text-right font-mono text-[14px] tabular-nums", now < time && "text-faint")}>
            {now < time ? "\u2013" : clockText(time)}
        </td>
    );
    return (
        <Step clock={clock} id="impact" title="Then one gets through">
            <Copy>
                The hypersonic missile covers {km(THIRD.km)} in {Math.round(THIRD.flight)} seconds and dodges on the
                way. All four layers fire.
            </Copy>
            <table className="mt-6 w-full border-collapse text-left">
                <caption className="sr-only">When each layer fires at the hypersonic missile and misses</caption>
                <thead>
                    <tr className="border-b border-line-2 font-display text-[14px] text-faint">
                        <th className="pb-2 font-semibold">Layer</th>
                        <th className="pb-2 text-right font-semibold">Fires</th>
                        <th className="pb-2 text-right font-semibold">Misses</th>
                    </tr>
                </thead>
                <tbody>
                    {shots.map((shot) => (
                        <tr key={shot.unit} className="border-b border-line">
                            <th scope="row" className="py-2 font-display text-[16px] font-semibold">
                                {LAYER_NAMES[shot.unit]}
                            </th>
                            {seen(shot.fired)}
                            {seen(shot.ended)}
                        </tr>
                    ))}
                </tbody>
            </table>
            <div className="mt-6">
                <div className="flex items-end justify-between">
                    <span className="font-display text-[17px] font-semibold">{TARGET.name}</span>
                    <span className="font-mono text-[30px] leading-none tabular-nums">
                        {left}
                        <span className="text-[17px] text-dim"> / {STRIKE.cityHp}</span>
                    </span>
                </div>
                <div aria-hidden className="mt-3 flex h-3.5 gap-[2px]">
                    {Array.from({length: 50}, (_, i) => (
                        <span
                            key={i}
                            className={cn(
                                "flex-1 transition-colors duration-[var(--dur-slow)]",
                                (i * STRIKE.cityHp) / 50 < left ? "bg-text" : "bg-red/45",
                            )}
                        />
                    ))}
                </div>
                <p
                    className={cn(
                        "mt-3 text-[15px] leading-relaxed text-dim transition-opacity duration-[var(--dur-slow)]",
                        !hit && "invisible opacity-0",
                    )}
                >
                    All four miss. That happens about one time in {ODDS_WORDS[ODDS] ?? ODDS}. It does {THIRD.damage}{" "}
                    damage, about {minutes} minutes of rebuilding. Either ICBM would have done {FIRST.damage} and
                    destroyed the city.
                </p>
            </div>
            <UnitLink icon="hypersonicbty" page="offense" name={UNITS.hypersonicbty.label}>
                Yours to build as well, with a {km(UNITS.hypersonicbty.range)} reach
            </UnitLink>
        </Step>
    );
}

// The last step on a wide screen is taller than the screen and holds its text still, so its clock has room to run.
function Reply({clock}) {
    const {reply} = STRIKE;
    return (
        <Step clock={clock} id="reply" title="Now it is your turn" last>
            <Copy>
                A silo in North Dakota answers the one that fired first. The rival has {Math.round(reply.flight)}{" "}
                seconds to stop it.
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
                Reaches {km(UNITS.silo.range)}, with {UNITS.silo.ammo.length} warheads to choose from
            </UnitLink>
            <p className="mt-6 text-[13px] leading-relaxed text-faint">
                Times are game time at 1× speed. The game rolls for every shot, so another run can end differently.
            </p>
        </Step>
    );
}

export default function AttackSteps({clock}) {
    return (
        <div className="lg:col-start-1 lg:row-start-2">
            <Launch clock={clock} />
            <Track clock={clock} />
            <Aegis clock={clock} />
            <Thaad clock={clock} />
            <Impact clock={clock} />
            <Reply clock={clock} />
        </div>
    );
}
