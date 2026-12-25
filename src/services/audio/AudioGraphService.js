// The shared Web Audio context, its buses, reverb and limiter, and the player's volumes. Only this file
// assigns them; the other audio files read them.

export let ctx = null;
export let sfxBus = null,
    musicBus = null,
    musicDuck = null;
let master = null,
    verb = null,
    verbReturn = null;
export let vols = {music: 0.5, sfx: 0.8};

export function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();

    // The compressor works as a limiter, so many explosions at once stay loud without
    // distorting.
    master = ctx.createGain();
    master.gain.value = 0.9;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.18;
    master.connect(limiter);
    limiter.connect(ctx.destination);

    // Reverb: one shared convolver with a procedural impulse response. Buses and
    // individual voices send to it; the wet return sums back at the master.
    verb = ctx.createConvolver();
    verb.buffer = impulse(3.2, 2.6);
    verbReturn = ctx.createGain();
    verbReturn.gain.value = 0.85;
    verb.connect(verbReturn);
    verbReturn.connect(master);

    // SFX bus → master (dry) plus a send into the reverb for tail/space.
    sfxBus = ctx.createGain();
    sfxBus.gain.value = vols.sfx;
    sfxBus.connect(master);
    const sfxSend = ctx.createGain();
    sfxSend.gain.value = 0.26;
    sfxBus.connect(sfxSend);
    sfxSend.connect(verb);

    // Music bus → duck gain → master. The duck node is what detonations pull down.
    musicBus = ctx.createGain();
    musicBus.gain.value = vols.music;
    musicDuck = ctx.createGain();
    musicDuck.gain.value = 1;
    musicBus.connect(musicDuck);
    musicDuck.connect(master);
    const musSend = ctx.createGain();
    musSend.gain.value = 0.4;
    musicDuck.connect(musSend);
    musSend.connect(verb);

    return ctx;
}

// Procedural reverb impulse: exponentially-decaying stereo noise. Decorrelated
// channels make the tail feel wide, not centred.
function impulse(dur, decay) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
            const env = Math.pow(1 - i / len, decay);
            d[i] = (Math.random() * 2 - 1) * env;
        }
    }
    return buf;
}

export function setVolumes(s) {
    vols = {music: s.musicVol ?? vols.music, sfx: s.sfxVol ?? vols.sfx};
    if (!ctx) return;
    const t = ctx.currentTime;
    musicBus.gain.setTargetAtTime(vols.music, t, 0.05);
    sfxBus.gain.setTargetAtTime(vols.sfx, t, 0.05);
}
