import {useCallback, useEffect, useRef} from "react";
import {useReducedMotion} from "motion/react";
import RaidBoard from "./RaidBoard.jsx";
import RaidCard from "./RaidCard.jsx";
import RaidResult from "./RaidResult.jsx";
import PlayCTA from "../landing/PlayCTA.jsx";
import useRaid from "../../hooks/raids/useRaid.js";
import {useHotkeys} from "../../hooks/input/useHotkeys.js";
import {RAID_BATTERIES} from "../../constants/raids/RaidConstants.js";
import {button} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {HIT_RULE, raidAnnouncement, raidInstruction} from "../../utils/raids/RaidWordsUtility.js";

const WIDE = 1024;

// The part of the map no text or card covers. Measured from the page, so the coast always
// sits beside the headline and above the cards.
function openMap(section, w, h) {
    if (w < WIDE) return {x: 46, y: 26, width: w - 46 - 104, height: h - 52};
    const board = section.getBoundingClientRect();
    const copy = section.querySelector("[data-raid-copy]").getBoundingClientRect();
    const x = copy.right - board.left + 90;
    return {x, y: 118, width: w - x - Math.max(170, w * 0.14), height: h - 118 - 268};
}

export default function RaidSection() {
    const sectionRef = useRef(null);
    const canvasRef = useRef(null);
    const againRef = useRef(false);
    const keysRef = useRef(false);
    const calm = useReducedMotion();
    const safeArea = useCallback((w, h) => openMap(sectionRef.current, w, h), []);
    const {state, ready, act, peek} = useRaid({canvasRef, safeArea, calm: !!calm});
    const {phase, demo, selected, batteries, score} = state;
    const over = phase === "done" && !demo;

    const select = (type) => act((scene) => scene.select(type));
    useHotkeys(
        Object.fromEntries(
            RAID_BATTERIES.map((b) => [b.hotkey, () => window.scrollY < window.innerHeight / 2 && select(b.type)]),
        ),
    );

    // The city buttons switch off as the raid starts and the cards leave when it ends. A visitor
    // on the keyboard is moved along with it instead of being dropped at the top of the page.
    useEffect(() => {
        if (!keysRef.current || demo) return;
        if (phase === "flying") sectionRef.current.querySelector(".db-raid-bar")?.focus({preventScroll: true});
        if (phase === "done") sectionRef.current.querySelector(".db-raid-result")?.focus({preventScroll: true});
        if (phase !== "planning") keysRef.current = phase !== "done";
    }, [phase, demo]);

    // The result takes the place of the cards, so focus follows a visitor who asks for another go.
    useEffect(() => {
        if (over || !againRef.current) return;
        againRef.current = false;
        sectionRef.current.querySelector(".db-raid-card")?.focus({preventScroll: true});
    }, [over]);

    return (
        <section ref={sectionRef} aria-label="Play a raid" className="db-raid">
            <RaidBoard
                canvasRef={canvasRef}
                state={state}
                ready={ready}
                onTap={(x, y) => act((scene) => scene.tap(x, y))}
                onHover={(x, y) => peek((scene) => scene.hover(x, y))}
                onLeave={() => peek((scene) => scene.leave())}
                onCity={(id) => {
                    keysRef.current = true;
                    act((scene) => scene.placeNear(id));
                }}
            />

            <div className="db-raid-frame">
                <div data-raid-copy className="db-raid-copy">
                    <h1 className="font-display text-[clamp(1.9rem,8.4vw,2.4rem)] font-bold leading-[1.02] text-text lg:text-[60px] lg:leading-[0.98]">
                        Can you hold the East Coast?
                    </h1>
                    <p className="mt-2 text-[15px] leading-snug text-soft lg:mt-5 lg:max-w-[400px] lg:text-[18px] lg:leading-normal">
                        DomeBreak is a free real-time strategy game of missile defense. Try a raid: stop twelve missiles
                        with three batteries. {HIT_RULE} Lose more than one and the coast is lost.
                    </p>
                </div>

                <div className={cn("db-raid-cta", over && "is-over")}>
                    <PlayCTA />
                    <p className="text-[14px] text-dim">For Mac and Windows</p>
                </div>

                <div className={cn("db-raid-hand", over && "is-over")}>
                    {over ? (
                        <RaidResult
                            state={state}
                            onAgain={() => {
                                againRef.current = true;
                                act((scene) => scene.restart());
                            }}
                        />
                    ) : (
                        <>
                            <div tabIndex={-1} className="db-raid-bar">
                                {phase === "planning" || demo ? (
                                    <p>{raidInstruction(state)}</p>
                                ) : (
                                    <dl className="db-raid-count">
                                        <div>
                                            <dt>Stopped</dt>
                                            <dd className="text-cyan">{score.stopped}</dd>
                                        </div>
                                        <div>
                                            <dt>Hit</dt>
                                            <dd className="text-danger">{score.hit}</dd>
                                        </div>
                                        <div>
                                            <dt>Still Coming</dt>
                                            <dd>{score.total - score.stopped - score.hit}</dd>
                                        </div>
                                    </dl>
                                )}
                                {demo ? (
                                    <button
                                        type="button"
                                        onClick={() => act((scene) => scene.restart())}
                                        className={button({variant: "default", size: "sm"})}
                                    >
                                        Take Over
                                    </button>
                                ) : (
                                    phase === "planning" &&
                                    batteries.length > 0 &&
                                    selected && (
                                        <button
                                            type="button"
                                            onClick={() => act((scene) => scene.launch())}
                                            className={button({variant: "default", size: "sm"})}
                                        >
                                            Start The Raid
                                        </button>
                                    )
                                )}
                            </div>
                            <div role="group" aria-label="Your batteries" className="db-raid-cards">
                                {RAID_BATTERIES.map((b) => (
                                    <RaidCard
                                        key={b.type}
                                        battery={b}
                                        selected={selected === b.type && !demo}
                                        placed={batteries.some((x) => x.type === b.type)}
                                        disabled={phase === "flying" && !demo}
                                        onSelect={() => select(b.type)}
                                    />
                                ))}
                            </div>
                        </>
                    )}
                </div>
            </div>

            <p role="status" className="sr-only">
                {raidAnnouncement(state)}
            </p>
        </section>
    );
}
