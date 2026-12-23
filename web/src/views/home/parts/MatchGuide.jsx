import {UNITS, UNIT_ICON} from "@game/constants/units/UnitConstants.js";
import {DIPLOMACY, NEUTRAL, OBJECTIVES_TUNING} from "@game/constants/games/GameConstants.js";
import {OBJECTIVES} from "@game/models/objectives/Objectives.js";
import GameIcon from "../../../components/icons/GameIcon.jsx";
import {container} from "../../../constants/styles/VariantConstants.js";
import {clockText} from "../../../utils/strikes/StrikeTimelineUtility.js";
import {cn} from "../../../utils/styles/ClassNameUtility.js";

const RADAR_SEC = UNITS.radar.buildTime;
const secondsFor = ({kind, type, need}) => (kind === "build" ? UNITS[type].buildTime * need : RADAR_SEC);

// Laid end to end, since a nation builds one thing at a time. Radar is counted once: how many a nation needs depends on
// how much land it has.
const GOALS = OBJECTIVES.reduce((list, {id, title, tasks}) => {
    const starts = list.length ? list.at(-1).ends : 0;
    const builds = tasks.filter(({kind}) => kind === "build");
    return [
        ...list,
        {id, title, builds, starts, ends: starts + tasks.reduce((sum, task) => sum + secondsFor(task), 0)},
    ];
}, []);
const TOTAL = GOALS.at(-1).ends;
const MINUTES = Array.from({length: Math.floor(TOTAL / 60) + 1}, (_, i) => i * 60);
const share = (seconds) => `${(seconds / TOTAL) * 100}%`;
const iconFor = (type) => UNIT_ICON[type] ?? type;

function nameFor(type, count) {
    const name = type === "launcher" ? "Mobile Launcher" : UNITS[type].label;
    if (count < 2) return name;
    return name.endsWith("y") ? `${name.slice(0, -1)}ies` : `${name}s`;
}

function Goal({goal, number}) {
    const {title, builds, starts, ends} = goal;
    return (
        <li className="grid border-b border-line lg:grid-cols-[26rem_minmax(0,1fr)]">
            <div className="flex gap-5 pt-4 max-lg:relative max-lg:bg-bg lg:py-4">
                <span className="w-4 shrink-0 font-mono text-[14px] leading-[26px] text-faint">{number}</span>
                <div>
                    <h3 className="text-block leading-[26px]">{title}</h3>
                    <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-[15px] text-dim">
                        {builds.map(({type, need}) => (
                            <li key={type} className="flex items-center gap-2">
                                <GameIcon name={iconFor(type)} size={16} className="text-text" />
                                {need} {nameFor(type, need)}
                            </li>
                        ))}
                        {!builds.length && (
                            <li className="flex items-center gap-2">
                                <GameIcon name="radar" size={16} className="text-text" />
                                Radar over {OBJECTIVES_TUNING.radarLandCover * 100}% of your land
                            </li>
                        )}
                    </ul>
                </div>
            </div>
            <div className="relative h-12 lg:h-auto">
                <span
                    aria-hidden
                    className="absolute top-1/2 flex h-5 -translate-y-1/2 gap-[2px]"
                    style={{left: share(starts), width: share(ends - starts)}}
                >
                    {builds.flatMap((task) =>
                        Array.from({length: task.need}, (_, n) => (
                            <span
                                key={`${task.type}${n}`}
                                className="flex min-w-0 items-center justify-center overflow-hidden bg-text text-bg"
                                style={{flex: UNITS[task.type].buildTime}}
                            >
                                <GameIcon name={iconFor(task.type)} size={14} className="max-sm:hidden" />
                            </span>
                        )),
                    )}
                    {!builds.length && <span className="flex-1 border border-dashed border-text" />}
                </span>
                <span
                    className={cn(
                        "absolute top-1/2 -translate-y-1/2 whitespace-nowrap font-mono text-[14px] tabular-nums",
                        ends > TOTAL * 0.75 ? "-translate-x-full pr-3" : "pl-3",
                    )}
                    style={{left: share(ends > TOTAL * 0.75 ? starts : ends)}}
                >
                    {ends - starts} s{!builds.length && <span className="text-dim"> each</span>}
                </span>
            </div>
        </li>
    );
}

const MODES = [
    [
        "Opponents",
        `1 to ${NEUTRAL.maxActive - 1} rival powers run by the computer`,
        "Friends and other players in a lobby",
    ],
    ["Clock", "Pause, or run from 0.5× to 10×", "One speed for everyone, no pause"],
    ["Hosting", "Your computer", "One player hosts, the rest connect directly"],
    ["Leaving", "Save and continue later", "The computer takes your nation. With one player left, the match ends"],
];

export default function MatchGuide() {
    return (
        <section id="features" className="scroll-mt-[var(--header)] border-t border-line bg-bg">
            <div className={cn(container(), "py-[var(--section)]")}>
                <div className="grid gap-6 lg:grid-cols-2 lg:gap-16">
                    <h2 className="max-w-[18ch] text-section leading-[1.06]">Six goals to get you started</h2>
                    <p className="max-w-[34rem] text-[17px] leading-[1.55] text-dim lg:pt-2">
                        You take one of 222 nations, and its production line builds one thing at a time. The goals start
                        with a bunker and end with missile silos. The bars show build time only: you also have to pay
                        for each one, and some need research first.
                    </p>
                </div>

                <div className="relative mt-12">
                    <div aria-hidden className="absolute inset-y-0 right-0 left-0 lg:left-[26rem]">
                        {MINUTES.map((at) => (
                            <span
                                key={at}
                                className="absolute inset-y-0 border-l border-line pl-1.5 font-mono text-[12px] leading-none text-faint max-sm:last:hidden sm:pl-2"
                                style={{left: share(at)}}
                            >
                                {clockText(at)}
                            </span>
                        ))}
                    </div>
                    <ol className="relative border-line-2 pt-6">
                        {GOALS.map((goal, i) => (
                            <Goal key={goal.id} goal={goal} number={i + 1} />
                        ))}
                    </ol>
                </div>

                <div className="mt-[var(--section)] grid gap-12 lg:grid-cols-2 lg:gap-16">
                    <div>
                        <h2 className="text-section leading-[1.06]">Two ways to win</h2>
                        <div className="mt-8 border-t border-line pt-6">
                            <div aria-hidden className="flex gap-1.5">
                                {Array.from({length: NEUTRAL.maxActive}, (_, i) => (
                                    <span
                                        key={i}
                                        className={cn(
                                            "h-6 flex-1 border",
                                            i ? "border-line-2 struck" : "border-accent bg-accent",
                                        )}
                                    />
                                ))}
                            </div>
                            <h3 className="mt-4 text-block">Be the last power standing</h3>
                            <p className="mt-1.5 text-[16px] leading-relaxed text-dim">
                                Between {NEUTRAL.minActive} and {NEUTRAL.maxActive} powers start. Outlast them all.
                            </p>
                        </div>
                        <div className="mt-8 border-t border-line pt-6">
                            <div aria-hidden className="relative h-6 border border-line-2">
                                <span
                                    className="absolute inset-y-0 left-0 bg-accent"
                                    style={{width: `${DIPLOMACY.dominationPopFrac * 100}%`}}
                                />
                            </div>
                            <h3 className="mt-4 text-block">Hold half the world</h3>
                            <p className="mt-1.5 text-[16px] leading-relaxed text-dim">
                                Rule {DIPLOMACY.dominationPopFrac * 100}% of everyone still alive.
                            </p>
                        </div>
                    </div>
                    <div>
                        <h2 className="text-section leading-[1.06]">Alone or online</h2>
                        <table className="mt-8 w-full border-collapse border-t border-line max-sm:block text-left text-[16px] leading-snug">
                            <thead className="max-sm:block">
                                <tr className="border-b border-line-2 font-display text-[17px] max-sm:grid max-sm:grid-cols-2">
                                    <th className="py-3 max-sm:hidden sm:w-[24%]">
                                        <span className="sr-only">What</span>
                                    </th>
                                    <th className="py-3 pr-4 font-semibold sm:w-[38%]">Solo</th>
                                    <th className="py-3 font-semibold">Online</th>
                                </tr>
                            </thead>
                            <tbody className="max-sm:block">
                                {MODES.map(([name, solo, online]) => (
                                    <tr
                                        key={name}
                                        className="border-b border-line align-top max-sm:grid max-sm:grid-cols-2"
                                    >
                                        <th
                                            scope="row"
                                            className="py-3.5 pr-4 font-display text-[15px] font-semibold text-faint max-sm:col-span-2 max-sm:pb-0"
                                        >
                                            {name}
                                        </th>
                                        <td className="py-3.5 pr-4">{solo}</td>
                                        <td className="py-3.5">{online}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </section>
    );
}
