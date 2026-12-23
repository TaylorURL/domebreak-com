import {useState} from "react";
import {OBJECTIVES} from "@game/models/objectives/Objectives.js";
import {UNITS, UNIT_ICON} from "@game/constants/units/UnitConstants.js";
import {DIPLOMACY, NEUTRAL, START_POINTS} from "@game/constants/games/GameConstants.js";
import GameIcon from "../icons/GameIcon.jsx";
import {cn} from "../../utils/styles/ClassNameUtility.js";

const STEPS = [
    {
        title: "Pick A Nation",
        body: `Take any of 222 nations, each with its real borders and cities. A match has ${NEUTRAL.minActive} to ${NEUTRAL.maxActive} powers, and the rest of the world stays neutral until someone takes it.`,
        shot: "new-game-61deb7",
        alt: "The New Game screen: a list of nations with the United States chosen, beside a globe turned to the Atlantic",
        phone: {src: "/shots/new-game-61deb7-phone.webp", width: 900, height: 720},
    },
    {
        title: "Build The Dome",
        body: `You open with ${START_POINTS} points by default. Spend them on radar, batteries, bases and the factories that pay for the next ones.`,
        shot: "dome-cover-65b6bb",
        alt: "The eastern United States in blue, with see-through defense domes over its batteries and cities",
        phone: {src: "/shots/dome-cover-65b6bb-phone.webp", width: 900, height: 720},
    },
    {
        title: "Plan The Strike",
        body: "Pick the launchers, choose the targets and see the paths on the map before you commit. Then the missiles fly in real time.",
        shot: "strike-plan-ec11a9",
        alt: "The Plan panel with missile silos and a submarine picked and Canada as the target, beside the war map",
        phone: {src: "/shots/strike-plan-ec11a9-phone.webp", width: 900, height: 571},
    },
    {
        title: "Win The War",
        body: `Be the last power standing, or hold ${Math.round(DIPLOMACY.dominationPopFrac * 100)}% of the world's surviving population, a share you can change.`,
        shot: "missiles-inbound-ccacd2",
        alt: "The United States at war, with nine missiles inbound and dashed red lines running to their targets",
        phone: {src: "/shots/missiles-inbound-ccacd2-phone.webp", width: 900, height: 720},
    },
];

const taskLine = (task) =>
    task.kind === "coverage"
        ? `Radar over ${Math.round(task.need * 100)}% of your land`
        : `${task.need} × ${UNITS[task.type].label}`;

const OBJECTIVE_ICON = ["bunker", "radar", "factory", "battery", "thaad", "silo"];

// The whole screen can't be read at a phone's width, so a phone gets the part that matters.
function PhoneShot({step}) {
    const {src, width, height} = step.phone;
    return (
        <div className="mb-5 mt-3 lg:hidden">
            <figure className="db-shot">
                <img src={src} alt={step.alt} width={width} height={height} loading="lazy" decoding="async" />
            </figure>
        </div>
    );
}

function Shot({step, className}) {
    return (
        <figure className={cn("db-shot", className)}>
            <img
                key={step.shot}
                src={`/shots/${step.shot}.webp`}
                srcSet={`/shots/${step.shot}-900w.webp 900w, /shots/${step.shot}-1600w.webp 1600w, /shots/${step.shot}.webp 2600w`}
                sizes="(min-width: 1024px) 780px, 100vw"
                alt={step.alt}
                width="2600"
                height="1626"
                loading="lazy"
                decoding="async"
            />
        </figure>
    );
}

export default function MatchSection() {
    const [open, setOpen] = useState(0);
    const step = STEPS[open];

    return (
        <div className="border-y border-line bg-bg-2">
            <section id="doctrine" className="db-section">
                <h2 className="db-h2">How A Match Goes</h2>

                <div className="db-match">
                    <ol className="db-steps">
                        {STEPS.map((s, i) => (
                            <li key={s.title}>
                                <button
                                    type="button"
                                    aria-pressed={i === open}
                                    onClick={() => setOpen(i)}
                                    className={cn("db-step", i === open && "is-open")}
                                >
                                    <span className="db-step-number">{i + 1}</span>
                                    <span>
                                        <span className="db-step-title">{s.title}</span>
                                        <span className="db-step-body">{s.body}</span>
                                    </span>
                                </button>
                                {i === open && <PhoneShot step={s} />}
                            </li>
                        ))}
                    </ol>
                    <Shot step={step} className="hidden lg:block" />
                </div>

                <h3 className="mt-12 font-display text-[22px] font-semibold text-text lg:mt-14 lg:text-[24px]">
                    Six objectives get you from an empty map to a full defense
                </h3>
                <ol className="db-objectives">
                    {OBJECTIVES.map((o, i) => (
                        <li key={o.id}>
                            <GameIcon name={UNIT_ICON[OBJECTIVE_ICON[i]]} size={26} className="text-cyan" />
                            <span className="mt-3 block font-display text-[18px] font-semibold leading-tight text-text">
                                {o.title}
                            </span>
                            <span className="mt-1.5 block text-[14px] leading-snug text-dim">
                                {o.tasks.map((t) => (
                                    <span key={t.id} className="block">
                                        {taskLine(t)}
                                    </span>
                                ))}
                            </span>
                        </li>
                    ))}
                </ol>
            </section>
        </div>
    );
}
