import {HERO_STEP, STEPS} from "../../constants/strikes/StrikeStepConstants.js";
import {STRIKE, countdownText} from "./StrikeTimelineUtility.js";

// How fast the clock and the chart catch up with the scroll, as the share of the gap closed per second.
const CATCH_UP = 9;

// Every moment a status on the readouts changes.
const EVENTS = [
    ...STRIKE.rounds.flatMap((round) => [round.launched, round.ended]),
    ...STRIKE.shots.flatMap((shot) => [shot.fired, shot.ended]),
    STRIKE.reply.launched,
    STRIKE.reply.lands,
];

export const stepFrom = (step) => step.from ?? STRIKE.start;
/** The moment a step's tab lands on and its text names. */
export const stepOpens = (step, still) => (still ? step.still : stepFrom(step));
export const stepTo = (step) => step.to ?? STRIKE.end + 2;

/** The big clock's words and digits at a moment. */
export function readingAt(time) {
    if (time < 0) return ["Time to impact", countdownText(-time)];
    if (time < STRIKE.reply.launched) return ["Denver is hit", "0:00"];
    if (time < STRIKE.reply.lands) return ["Your reply lands in", countdownText(STRIKE.reply.lands - time)];
    return ["Your reply lands", "0:00"];
}

/**
 * The one clock the chart, the readouts and the timeline share. Above the first step it runs by itself at the game's
 * 1x speed and loops; from there on the scroll sets it. `advance` is called once a frame by the chart.
 */
export function createStrikeClock() {
    const listeners = new Set();
    const clock = {
        time: HERO_STEP.opens,
        target: HERO_STEP.opens,
        step: HERO_STEP.id,
        // How far through the current step the reader is, 0 to 1.
        progress: 0,
        playing: true,
        still: false,
        snapshot: null,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        read: () => clock.snapshot,
        /** Tells the readouts, but only when something they show has changed. */
        publish() {
            const [words, digits] = readingAt(clock.time);
            const events = EVENTS.filter((at) => clock.time >= at).length;
            const old = clock.snapshot;
            if (
                old &&
                old.words === words &&
                old.digits === digits &&
                old.events === events &&
                old.step === clock.step &&
                old.playing === clock.playing &&
                old.still === clock.still
            )
                return;
            const {time, step, playing, still} = clock;
            clock.snapshot = {words, digits, events, time, step, playing, still};
            for (const listener of listeners) listener();
        },
        toggle() {
            clock.playing = !clock.playing;
            clock.publish();
        },
        /** Shows one fixed moment per step instead of running, for visitors who ask for less motion. */
        setStill(still) {
            clock.still = still;
            clock.playing = !still;
            clock.publish();
        },
        place(step, progress) {
            clock.step = step;
            clock.progress = progress;
            if (step === HERO_STEP.id) {
                if (clock.still) clock.target = HERO_STEP.still;
            } else {
                const at = STEPS.find(({id}) => id === step);
                clock.target = clock.still
                    ? at.still
                    : stepFrom(at) + (stepTo(at) - stepFrom(at)) * Math.min(1, progress / (at.done ?? 1));
            }
            if (clock.still) clock.time = clock.target;
            clock.publish();
        },
        /** Moves the clock on by `seconds` and says whether anything is still moving. */
        advance(seconds) {
            if (clock.still) return false;
            let moving = true;
            if (clock.step === HERO_STEP.id) {
                if (clock.playing) clock.time += seconds;
                else moving = false;
                if (clock.time > HERO_STEP.holds) clock.time = STRIKE.start;
                clock.target = clock.time;
            } else {
                const gap = clock.target - clock.time;
                moving = Math.abs(gap) > 0.01;
                clock.time = moving ? clock.time + gap * (1 - Math.exp(-CATCH_UP * seconds)) : clock.target;
            }
            clock.publish();
            return moving;
        },
    };
    clock.publish();
    return clock;
}
