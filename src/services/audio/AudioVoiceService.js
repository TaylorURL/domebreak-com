// The voices every sound effect is built from: a tone, a burst of filtered noise and a slow chord.
import {clampSym} from "../../utils/math/MathUtility.js";
import {ctx, sfxBus} from "./AudioGraphService.js";

let noiseBuf = null;
let panCtx = 0,
    gainCtx = 1; // per-call spatial context read by tone()/burst()

// Sets the pan and loudness every voice started next is given.
export function setSpatial(pan, gain) {
    panCtx = pan;
    gainCtx = gain;
}

// Shared 2s white-noise buffer for explosions/whooshes (cheaper than per-shot buffers).
function noise() {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
}

// Route a voice's tail node to a bus, inserting a stereo panner when the call
// carries spatial context. Keeps every synth function pan-aware for free.
function out(node, bus, pan) {
    const p = pan ?? panCtx;
    if (p) {
        const sp = ctx.createStereoPanner();
        sp.pan.value = clampSym(p, 1);
        node.connect(sp).connect(bus);
    } else {
        node.connect(bus);
    }
}

// One enveloped oscillator into a bus. freq may glide to freq2 over the duration.
export function tone(bus, {type = "sine", freq, freq2, dur = 0.15, vol = 0.4, at = 0, attack = 0.005, pan}) {
    const t0 = ctx.currentTime + at;
    const o = ctx.createOscillator(),
        g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (freq2) o.frequency.exponentialRampToValueAtTime(Math.max(1, freq2), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol * gainCtx, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    out(g, bus, pan);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
}

// Enveloped noise through a (possibly sweeping) filter — the body of every boom,
// whoosh, click, and radar sweep — every voice below is built out of this.
export function burst(
    bus,
    {dur = 0.4, vol = 0.5, at = 0, attack = 0.005, filter = "lowpass", from = 800, to = 120, q = 1, pan},
) {
    const t0 = ctx.currentTime + at;
    const s = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        g = ctx.createGain();
    s.buffer = noise();
    s.loop = true;
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol * gainCtx, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g);
    out(g, bus, pan);
    s.start(t0);
    s.stop(t0 + dur + 0.05);
}

// A soft, slow chord used for the win and peace sounds.
export function swell(freqs, {dur = 2, vol = 0.14, type = "sine", attack, cutoff = 900, at = 0, pan} = {}) {
    const t0 = ctx.currentTime + at;
    const a = attack ?? dur * 0.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol * gainCtx, t0 + a);
    g.gain.setValueAtTime(vol * gainCtx, t0 + dur - a * 0.6);
    g.gain.linearRampToValueAtTime(0, t0 + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = cutoff;
    lp.connect(g);
    out(g, sfxBus, pan);
    freqs.forEach((fr, i) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = fr;
        o.detune.value = i % 2 ? 5 : -5;
        o.connect(lp);
        o.start(t0);
        o.stop(t0 + dur + 0.05);
    });
}
