// The soundtrack: a slow background that gets tenser as fighting heats up and dips under explosions.
import {clampSym} from "../../utils/math/MathUtility.js";
import {ctx, musicBus, musicDuck, vols} from "./AudioGraphService.js";

let musicTimer = null,
    nextChordAt = 0,
    nextPingAt = 0,
    nextBeatAt = 0,
    chordIdx = 0;
let heat = 0; // 0..1 combat intensity, bumped by violent cues, decayed by the music scheduler

// Pull the music down hard then let it swell back — sidechain feel under impacts.
export function duck(depth = 0.45, hold = 0.12, recover = 0.9) {
    if (!musicDuck) return;
    const t = ctx.currentTime;
    musicDuck.gain.cancelScheduledValues(t);
    musicDuck.gain.setValueAtTime(musicDuck.gain.value, t);
    musicDuck.gain.linearRampToValueAtTime(1 - depth, t + 0.02);
    musicDuck.gain.setValueAtTime(1 - depth, t + hold);
    musicDuck.gain.linearRampToValueAtTime(1, t + hold + recover);
}

// Raise combat heat (clamped) — the soundtrack reads this to layer tension.
export function heatBump(x) {
    heat = Math.min(1, heat + x);
}

// A slow, dark background with no melody that gets tenser with `heat`. Notes are
// scheduled a bar ahead so the 1-second timer never leaves a gap.
const CHORDS = [
    // Am - F - G - Em, voiced low and open
    [110.0, 164.81, 220.0, 261.63],
    [87.31, 130.81, 174.61, 220.0],
    [98.0, 146.83, 196.0, 246.94],
    [82.41, 123.47, 164.81, 196.0],
];
const BAR = 14; // seconds per chord — long enough that the bed reads as brooding, not rhythmic

function padChord(freqs, t0) {
    const life = BAR + 7; // overlap into the next bar for a seamless crossfade
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(220, t0); // opens and closes again, so the bed breathes
    f.frequency.linearRampToValueAtTime(420, t0 + life / 2);
    f.frequency.linearRampToValueAtTime(200, t0 + life);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.05, t0 + 5);
    g.gain.setValueAtTime(0.05, t0 + life - 6);
    g.gain.linearRampToValueAtTime(0, t0 + life);
    f.connect(g).connect(musicBus);
    // Two detuned saws per note, panned apart, for a wide analog pad.
    freqs.forEach((fr, i) => {
        [
            [-7, -0.35 - i * 0.05],
            [7, 0.35 + i * 0.05],
        ].forEach(([det, pan]) => {
            const o = ctx.createOscillator(),
                sp = ctx.createStereoPanner();
            o.type = "sawtooth";
            o.frequency.value = fr;
            o.detune.value = det;
            sp.pan.value = clampSym(pan, 1);
            o.connect(sp).connect(f);
            o.start(t0);
            o.stop(t0 + life);
        });
    });
    const sub = ctx.createOscillator(),
        sg = ctx.createGain(); // sine an octave under the root
    sub.type = "sine";
    sub.frequency.value = freqs[0] / 2;
    sg.gain.setValueAtTime(0, t0);
    sg.gain.linearRampToValueAtTime(0.12, t0 + 5);
    sg.gain.setValueAtTime(0.12, t0 + life - 6);
    sg.gain.linearRampToValueAtTime(0, t0 + life);
    sub.connect(sg).connect(musicBus);
    sub.start(t0);
    sub.stop(t0 + life);
}

function ping(t0) {
    // sparse, low sonar ping — the only bright thing, kept faint
    const o = ctx.createOscillator(),
        g = ctx.createGain(),
        d = ctx.createDelay(2),
        fb = ctx.createGain();
    const sp = ctx.createStereoPanner();
    o.type = "sine";
    o.frequency.value = 932.33;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.024, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
    d.delayTime.value = 0.8;
    fb.gain.value = 0.42; // echo trail
    sp.pan.value = -0.5 + Math.random();
    o.connect(g);
    g.connect(sp).connect(musicBus);
    g.connect(d);
    d.connect(fb).connect(d);
    d.connect(musicBus);
    o.start(t0);
    o.stop(t0 + 0.6);
}

// A low heartbeat, plus a dark drone when the fighting is heavy. Both get louder
// with `level`.
function tension(t0, level) {
    const thump = ctx.createOscillator(),
        tg = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(74, t0);
    thump.frequency.exponentialRampToValueAtTime(38, t0 + 0.28);
    tg.gain.setValueAtTime(0, t0);
    tg.gain.linearRampToValueAtTime(0.17 * level, t0 + 0.012);
    tg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
    thump.connect(tg).connect(musicBus);
    thump.start(t0);
    thump.stop(t0 + 0.36);
    if (level > 0.55) {
        // high heat only: a low, dark, dissonant drone swell
        const a = ctx.createOscillator(),
            b = ctx.createOscillator(),
            sg = ctx.createGain();
        a.type = "sawtooth";
        b.type = "sawtooth";
        a.frequency.value = 233; // minor second against the note below, kept low so it reads as dread
        b.frequency.value = 246.94;
        sg.gain.setValueAtTime(0, t0);
        sg.gain.linearRampToValueAtTime(0.03 * level, t0 + 0.4);
        sg.gain.linearRampToValueAtTime(0, t0 + 1.6);
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 1200;
        a.connect(sg);
        b.connect(sg);
        sg.connect(lp).connect(musicBus);
        a.start(t0);
        b.start(t0);
        a.stop(t0 + 1.7);
        b.stop(t0 + 1.7);
    }
}

const BEAT = 2.5; // seconds per tension beat

export function startMusic() {
    if (musicTimer || !ctx) return;
    nextChordAt = ctx.currentTime + 0.1;
    nextPingAt = ctx.currentTime + 8;
    nextBeatAt = ctx.currentTime + 2.5;
    musicTimer = setInterval(() => {
        if (ctx.state !== "running") return;
        heat = Math.max(0, heat * 0.82 - 0.01); // decay combat tension toward calm
        if (vols.music <= 0) return; // muted: idle until turned back up
        while (nextChordAt < ctx.currentTime + BAR) {
            // keep one bar scheduled ahead
            padChord(CHORDS[chordIdx % CHORDS.length], nextChordAt);
            chordIdx++;
            nextChordAt += BAR;
        }
        if (nextPingAt < ctx.currentTime + 2) {
            ping(nextPingAt);
            nextPingAt += 12 + Math.random() * 14; // irregular gap so the ping never sounds metered
        }
        while (nextBeatAt < ctx.currentTime + BEAT) {
            if (heat > 0.12) tension(nextBeatAt, heat); // heartbeat only while things burn
            nextBeatAt += BEAT;
        }
    }, 1000);
}

// If music was muted when playback started the scheduler idled, so its next chord moves to now.
export function resumeChords() {
    if (vols.music > 0 && musicTimer && nextChordAt < ctx.currentTime) nextChordAt = ctx.currentTime + 0.1;
}
