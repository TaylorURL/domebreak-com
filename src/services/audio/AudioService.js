// Every sound is made live with the Web Audio API, so the game ships no audio files.
// Browsers block audio until the first click, so the soundtrack starts then.

import {ctx, ensureCtx, setVolumes, sfxBus, vols} from "./AudioGraphService.js";
import {duck, heatBump, resumeChords, startMusic} from "./AudioMusicService.js";
import {burst, setSpatial, swell, tone} from "./AudioVoiceService.js";

const lastAt = {}; // per-sound throttle so AI missile barrages don't stack into white noise

// Volumes are balanced against each other; the player's effects volume applies on top.
// Keep sounds low and muffled, with no bright beeps.
const SFX = {
    // UI: muted, tactile clicks; felt more than heard
    click: () => burst(sfxBus, {dur: 0.035, vol: 0.13, filter: "lowpass", from: 1100, to: 380, q: 0.6}),
    hover: () => burst(sfxBus, {dur: 0.022, vol: 0.045, filter: "lowpass", from: 1600, to: 700, q: 0.5}),
    tab: () => {
        burst(sfxBus, {dur: 0.04, vol: 0.11, filter: "lowpass", from: 1400, to: 500, q: 0.6});
        tone(sfxBus, {type: "sine", freq: 210, dur: 0.06, vol: 0.05, attack: 0.004});
    },
    toggle: () => burst(sfxBus, {dur: 0.05, vol: 0.1, filter: "bandpass", from: 900, to: 500, q: 0.8}),
    open: () => {
        // a low, airy in-swell — a panel sliding into place
        burst(sfxBus, {dur: 0.28, vol: 0.09, attack: 0.08, filter: "lowpass", from: 400, to: 1200});
        tone(sfxBus, {type: "sine", freq: 160, freq2: 240, dur: 0.22, vol: 0.07, attack: 0.04});
    },
    close: () => {
        burst(sfxBus, {dur: 0.22, vol: 0.08, filter: "lowpass", from: 1200, to: 300});
        tone(sfxBus, {type: "sine", freq: 240, freq2: 130, dur: 0.18, vol: 0.06, attack: 0.02});
    },
    error: () => {
        // a dull, low negative thud — no buzzer
        burst(sfxBus, {dur: 0.2, vol: 0.16, filter: "lowpass", from: 420, to: 110, q: 0.7});
        tone(sfxBus, {type: "sine", freq: 150, freq2: 90, dur: 0.2, vol: 0.11, attack: 0.006});
    },
    confirm: () => {
        // one warm, soft mid tone — a muted acknowledgement
        tone(sfxBus, {type: "sine", freq: 330, dur: 0.14, vol: 0.12, attack: 0.008});
        burst(sfxBus, {dur: 0.05, vol: 0.06, filter: "lowpass", from: 900, to: 400});
    },
    // Ordnance: filtered air and low concussion, not lasers
    launch: () => {
        // ignition thump → breathy sustained rocket → low departing rumble
        burst(sfxBus, {dur: 0.14, vol: 0.32, attack: 0.002, filter: "lowpass", from: 1400, to: 260});
        burst(sfxBus, {dur: 1.5, vol: 0.26, attack: 0.18, filter: "bandpass", from: 180, to: 720, q: 1.1});
        burst(sfxBus, {dur: 1.2, vol: 0.1, attack: 0.14, filter: "highpass", from: 700, to: 300});
        tone(sfxBus, {type: "sine", freq: 58, freq2: 90, dur: 1.3, vol: 0.16, attack: 0.12});
    },
    boom: () => {
        // muffled concussion: transient, detuned low body, sub, debris tail
        heatBump(0.5);
        duck(0.4, 0.1, 0.85);
        burst(sfxBus, {dur: 0.05, vol: 0.42, attack: 0.001, filter: "lowpass", from: 3200, to: 900});
        burst(sfxBus, {dur: 0.8, vol: 0.55, from: 700, to: 55});
        tone(sfxBus, {type: "sine", freq: 96, freq2: 32, dur: 0.55, vol: 0.42});
        tone(sfxBus, {type: "sine", freq: 74, freq2: 28, dur: 0.6, vol: 0.32});
        burst(sfxBus, {dur: 0.55, vol: 0.16, at: 0.09, filter: "lowpass", from: 500, to: 140, q: 0.6});
    },
    destroy: () => {
        // the big one: concussion, deep rolling sub, long debris rain
        heatBump(0.85);
        duck(0.55, 0.14, 1.15);
        burst(sfxBus, {dur: 0.07, vol: 0.5, attack: 0.001, filter: "lowpass", from: 3600, to: 800});
        burst(sfxBus, {dur: 1.7, vol: 0.68, from: 900, to: 34});
        tone(sfxBus, {type: "sine", freq: 82, freq2: 24, dur: 1.4, vol: 0.5});
        tone(sfxBus, {type: "sine", freq: 48, freq2: 19, dur: 1.7, vol: 0.36});
        burst(sfxBus, {dur: 1.3, vol: 0.24, at: 0.14, from: 460, to: 45, q: 0.6});
        burst(sfxBus, {dur: 1.0, vol: 0.12, at: 0.34, filter: "lowpass", from: 1400, to: 300, q: 0.5});
    },
    intercept: () => {
        // a filtered zip meeting a contained, muffled pop
        heatBump(0.2);
        burst(sfxBus, {dur: 0.3, vol: 0.32, filter: "bandpass", from: 1800, to: 400, q: 1.1});
        burst(sfxBus, {dur: 0.18, vol: 0.28, at: 0.05, filter: "lowpass", from: 1600, to: 300});
        tone(sfxBus, {type: "sine", freq: 150, freq2: 60, dur: 0.16, vol: 0.14, at: 0.05});
    },
    miss: () => burst(sfxBus, {dur: 0.4, vol: 0.18, from: 520, to: 70}),
    fizzle: () => burst(sfxBus, {dur: 0.32, vol: 0.14, filter: "lowpass", from: 420, to: 70, q: 0.5}),
    mirv: () => {
        // warhead bus separates — a few soft mechanical clunks, not beeps
        heatBump(0.35);
        for (let i = 0; i < 4; i++)
            burst(sfxBus, {
                dur: 0.06,
                vol: 0.13,
                at: i * 0.05,
                filter: "bandpass",
                from: 700 - i * 60,
                to: 200,
                q: 1.2,
            });
        tone(sfxBus, {type: "sine", freq: 90, freq2: 50, dur: 0.2, vol: 0.1, at: 0.02});
    },
    detected: () => {
        // radar sweep hiss + two low warning pulses — alerting, not chiptune
        burst(sfxBus, {dur: 0.55, vol: 0.12, filter: "bandpass", from: 900, to: 2600, q: 3});
        for (let i = 0; i < 2; i++)
            tone(sfxBus, {
                type: "triangle",
                freq: 320,
                dur: 0.18,
                vol: 0.11,
                at: i * 0.26,
                attack: 0.02,
                freq2: 260,
            });
    },
    war: () => {
        // slow air-raid siren wail (up then down) over a low dread swell
        heatBump(0.5);
        tone(sfxBus, {type: "sawtooth", freq: 300, freq2: 520, dur: 0.9, vol: 0.13, attack: 0.15});
        tone(sfxBus, {type: "sawtooth", freq: 520, freq2: 300, dur: 0.9, vol: 0.13, at: 0.9, attack: 0.05});
        tone(sfxBus, {type: "sine", freq: 50, freq2: 42, dur: 2.0, vol: 0.22, attack: 0.5});
    },
    peace: () =>
        // a warm, low chord that swells and settles — release of tension
        swell([130.81, 164.81, 196.0, 261.63], {dur: 2.0, vol: 0.13, cutoff: 700}),
    research: () => {
        // understated: a soft airy rise and a quiet mid tone
        burst(sfxBus, {dur: 0.3, vol: 0.07, attack: 0.1, filter: "bandpass", from: 500, to: 1400, q: 1});
        tone(sfxBus, {type: "sine", freq: 300, freq2: 360, dur: 0.3, vol: 0.08, attack: 0.05});
    },
    built: () => {
        // a low mechanical settle — construction thunk
        burst(sfxBus, {dur: 0.12, vol: 0.16, filter: "lowpass", from: 700, to: 160});
        tone(sfxBus, {type: "sine", freq: 130, freq2: 90, dur: 0.18, vol: 0.1, attack: 0.006});
    },
    win: () =>
        // slow, deep, resolved chord swell — cinematic, not a fanfare
        swell([98.0, 146.83, 196.0, 293.66], {dur: 2.6, vol: 0.15, cutoff: 900, attack: 1.0}),
    lose: () => {
        // a low drone sinking in pitch under dark noise — ominous
        tone(sfxBus, {type: "sine", freq: 140, freq2: 44, dur: 2.4, vol: 0.2, attack: 0.15});
        tone(sfxBus, {type: "sine", freq: 92, freq2: 30, dur: 2.4, vol: 0.16, attack: 0.2});
        burst(sfxBus, {dur: 2.2, vol: 0.08, filter: "lowpass", from: 300, to: 60});
    },
};

// Minimum ms between repeats of the same effect — mass AI strikes stay audible, not deafening.
const GAP = {
    launch: 110,
    boom: 80,
    destroy: 220,
    intercept: 70,
    miss: 80,
    fizzle: 80,
    mirv: 140,
    detected: 600,
    hover: 40,
    click: 25,
    tab: 60,
};

// Fire a named effect. `opts` may carry spatial context: pan (-1 left .. 1 right)
// and gain (0..1 distance attenuation), applied to every voice in the effect.
export function sfx(name, opts) {
    if (!ctx || ctx.state !== "running" || !SFX[name] || vols.sfx <= 0) return;
    const now = performance.now();
    if (now - (lastAt[name] || 0) < (GAP[name] ?? 30)) return;
    lastAt[name] = now;
    setSpatial(opts?.pan ?? 0, opts?.gain ?? 1);
    SFX[name]();
    setSpatial(0, 1);
}

export function applyAudioSettings(s) {
    setVolumes(s);
    if (ctx) resumeChords();
}

// Call once at app mount. Arms the one-time unlock gesture (creates/resumes the
// context and starts the soundtrack) and the app-wide button UI sounds.
export function initAudio(settings) {
    applyAudioSettings(settings);
    const unlock = () => {
        const c = ensureCtx();
        if (!c) return;
        applyAudioSettings({musicVol: vols.music, sfxVol: vols.sfx}); // bind saved levels to the live buses
        c.resume()
            .then(() => startMusic())
            .catch(() => {});
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    // Every real <button> press clicks; hovering a button gives a faint tick.
    // One delegated pair of listeners instead of wiring each component.
    window.addEventListener("pointerdown", (e) => {
        const b = e.target?.closest?.("button");
        if (b && !b.disabled) sfx("click");
    });
    let lastHover = null;
    window.addEventListener("pointerover", (e) => {
        const b = e.target?.closest?.("button");
        if (b && b !== lastHover && !b.disabled) sfx("hover");
        lastHover = b;
    });
}
