import {useEffect, useRef} from "react";
import {Pause, Play} from "lucide-react";
import {HERO_STEP, STEPS} from "../../../constants/strikes/StrikeStepConstants.js";
import {useClockReading} from "../../../hooks/strikes/useStrikeClock.js";
import {stepOpens} from "../../../utils/strikes/StrikeClockUtility.js";
import {STRIKE, clockText} from "../../../utils/strikes/StrikeTimelineUtility.js";
import {cn} from "../../../utils/styles/ClassNameUtility.js";

const NAMES = {aegis: "Aegis", thaad: "THAAD", patriot: "Patriot", battery: "SAM"};
const SPAN = STRIKE.end + 3 - STRIKE.start;
const share = (time) => ((time - STRIKE.start) / SPAN) * 100;
const AXIS = [-60, -45, -30, -15, 0, 15, 30, 45, 60];

function statusOf(round, time) {
    if (time < round.launched) return ["Not launched", "text-faint"];
    const shot = STRIKE.shots.find((s) => s.round === round.id && time >= s.fired && time < s.ended);
    if (time < round.ended) return shot ? [`${NAMES[shot.unit]} firing`, "text-cyan"] : ["Inbound", "text-[#ff8b83]"];
    return round.stops ? [`Stopped by ${NAMES[round.stops]}`, "text-cyan"] : ["Hit Denver", "text-[#ff8b83]"];
}

function Rounds({time}) {
    return (
        <table data-over className="absolute right-6 top-8 border-collapse bg-[rgba(5,8,12,0.82)] max-xl:hidden">
            <caption className="sr-only">Where each missile is now</caption>
            <tbody>
                {STRIKE.rounds.map((round) => {
                    const [words, color] = statusOf(round, time);
                    return (
                        <tr key={round.id} className="border-b border-line last:border-b-0">
                            <th scope="row" className="py-2 pl-3 pr-5 text-left font-mono text-[12px] font-normal">
                                {round.id}
                            </th>
                            <td className={cn("w-[9.5rem] py-2 pr-3 text-[13px]", color)}>{words}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

// One line per missile, laid out on the same clock: when it flew, who fired at it and how it ended.
function Tracks({clock, eachFrame}) {
    const cursor = useRef(null);
    useEffect(() => {
        const place = ({time}) => {
            if (cursor.current) cursor.current.style.transform = `translateX(${Math.min(100, share(time))}%)`;
        };
        // A still chart may draw no further frame, so the cursor starts where the clock is.
        place(clock);
        return eachFrame(place);
    }, [clock, eachFrame]);
    const rows = [
        ...STRIKE.rounds.map((round) => ({...round, own: false})),
        {...STRIKE.reply, id: "REPLY", own: true, stops: null},
    ];
    return (
        <div aria-hidden className="relative flex">
            <div className="w-[62px] shrink-0 max-lg:hidden">
                {rows.map(({id}) => (
                    <div key={id} className="h-[16px] font-mono text-[12px] leading-[16px] text-dim">
                        {id}
                    </div>
                ))}
            </div>
            <div className="relative min-w-0 flex-1 overflow-x-clip">
                {AXIS.map((time) => (
                    <span
                        key={time}
                        className={cn("absolute top-0 bottom-4 w-px", time ? "bg-line" : "bg-red/70")}
                        style={{left: `${share(time)}%`}}
                    />
                ))}
                {rows.map((round) => (
                    <div key={round.id} className="relative h-[9px] lg:h-[16px]">
                        <span
                            className={cn(
                                "absolute top-1/2 h-[2px] -translate-y-1/2",
                                round.own ? "bg-accent-hi" : "bg-red",
                            )}
                            style={{left: `${share(round.launched)}%`, right: `${100 - share(round.ended)}%`}}
                        />
                        {STRIKE.shots
                            .filter((shot) => shot.round === round.id)
                            .map((shot) => (
                                <span
                                    key={shot.unit}
                                    className={cn(
                                        "absolute top-1/2 h-[8px] -translate-x-1/2 -translate-y-1/2 lg:h-[10px]",
                                        shot.hit ? "w-[8px] bg-cyan lg:w-[10px]" : "w-[2px] bg-cyan/70",
                                    )}
                                    style={{left: `${share(shot.ended)}%`}}
                                />
                            ))}
                        {!round.stops && (
                            <span
                                className={cn(
                                    "absolute top-1/2 h-[8px] w-[8px] -translate-x-1/2 -translate-y-1/2 border-2 bg-bg lg:h-[10px] lg:w-[10px]",
                                    round.own ? "border-accent-hi" : "border-red",
                                )}
                                style={{left: `${share(round.ended)}%`}}
                            />
                        )}
                    </div>
                ))}
                <div
                    ref={cursor}
                    className="pointer-events-none absolute inset-x-0 top-0 bottom-4 will-change-transform"
                >
                    <div className="absolute inset-y-0 left-0 w-full bg-[rgba(5,8,12,0.62)]" />
                    <div className="absolute -top-1 bottom-0 left-0 w-px bg-text" />
                </div>
                <div className="relative h-4 font-mono text-[11px] leading-none text-dim">
                    {AXIS.map((time) => (
                        <span
                            key={time}
                            className={cn("absolute top-1.5 -translate-x-1/2 lg:top-1", time % 60 && "max-lg:hidden")}
                            style={{left: `${share(time)}%`}}
                        >
                            {time === 0 ? "Impact" : `${time > 0 ? "+" : "\u2212"}${clockText(time)}`}
                        </span>
                    ))}
                </div>
            </div>
        </div>
    );
}

function StepTabs({step, still}) {
    const go = (id) => document.querySelector(`[data-step="${id}"]`)?.scrollIntoView({block: "start"});
    return (
        <div className="mt-3 grid grid-cols-6 border-t border-line max-lg:hidden">
            {STEPS.map((at) => (
                <button
                    key={at.id}
                    type="button"
                    onClick={() => go(at.id)}
                    aria-current={step === at.id ? "step" : undefined}
                    className={cn(
                        "-mt-px flex flex-col items-start border-t-2 pt-2.5 pb-1 text-left transition-colors duration-[var(--dur-fast)] cursor-pointer",
                        step === at.id ? "border-text text-text" : "border-transparent text-dim hover:text-text",
                    )}
                >
                    <span className="font-display text-[15px] font-semibold leading-tight">{at.tab}</span>
                    <span className="mt-0.5 font-mono text-[12px] text-faint">
                        {`${stepOpens(at, still) < 0 ? "\u2212" : "+"}${clockText(stepOpens(at, still))}`}
                    </span>
                </button>
            ))}
        </div>
    );
}

/** The clock, the state of each missile and the timeline, laid over the chart. */
export default function ChartReadout({clock, eachFrame}) {
    const {time, words, digits, step, playing, still} = useClockReading(clock);
    const looping = step === HERO_STEP.id && !still;
    return (
        <>
            <div
                data-over
                className="absolute left-0 top-0 bg-[rgba(5,8,12,0.82)] py-1.5 pl-5 pr-4 lg:left-6 lg:top-8 lg:px-4 lg:py-3"
            >
                <div className="font-display text-[13px] font-semibold text-dim lg:text-[15px]">{words}</div>
                <div className="font-mono text-[30px] leading-none tabular-nums lg:mt-1 lg:text-clock">{digits}</div>
            </div>
            <Rounds time={time} />
            {looping && (
                <button
                    data-over
                    type="button"
                    onClick={clock.toggle}
                    aria-label={playing ? "Pause the attack" : "Run the attack"}
                    className="absolute right-0 top-0 flex h-11 w-11 cursor-pointer items-center justify-center bg-[rgba(5,8,12,0.82)] text-dim transition-colors duration-[var(--dur-fast)] hover:text-text lg:left-6 lg:right-auto lg:top-[132px] lg:h-9 lg:w-9"
                >
                    {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
                </button>
            )}
            <div
                data-over
                className="absolute inset-x-0 bottom-0 bg-bg px-5 py-2 lg:border-t lg:border-line lg:px-6 lg:pt-4 lg:pb-3"
            >
                <Tracks clock={clock} eachFrame={eachFrame} />
                <StepTabs step={step} still={still} />
            </div>
        </>
    );
}
