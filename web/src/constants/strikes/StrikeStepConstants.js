// The attack, step by step. `from` and `to` are clock seconds, with the hypersonic round's impact at zero: scrolling
// through a step runs the clock between them, starting where its tab lands. `still` is the one moment shown to visitors
// who ask for less motion. `view` is the ground the chart must show, in kilometers from the target: left, top, right, bottom. A step with
// `viewEnd` moves there as its clock runs. One with `done` reaches `to` that far through the step, so what its text
// reports happens while that text is on screen.
export const HERO_STEP = {
    id: "hero",
    still: -14,
    opens: -27,
    holds: 7,
    view: [-4700, -9700, 3100, 700],
};

export const STEPS = [
    {id: "launch", tab: "Launch", from: null, to: -45, still: -60, view: [-4200, -11400, 2600, -6000]},
    {
        id: "track",
        tab: "Track",
        from: -45,
        to: -22,
        still: -30,
        view: [-3000, -6900, 3000, 900],
        viewEnd: [-2500, -4000, 2500, 900],
    },
    {id: "aegis", tab: "Aegis", from: -22, to: -15.4, done: 0.6, still: -15.45, view: [-2500, -4000, 2500, 500]},
    {id: "thaad", tab: "THAAD", from: -15.4, to: -13, done: 0.6, still: -12.9, view: [-2100, -3500, 2100, 700]},
    {id: "impact", tab: "Impact", from: -13, to: 3.9, done: 0.5, still: 1, view: [-3300, -3200, 1700, 700]},
    {id: "reply", tab: "Reply", from: 4, to: null, done: 0.9, still: 34, view: [-3200, -9700, 3200, 700]},
];

// How strongly each step shows the reach of a sensor or battery, from 0 to 1.
export const STEP_RINGS = {
    hero: {aegis: 0.3, thaad: 0, patriot: 0, battery: 0, radar: 0, reconsat: 0},
    launch: {aegis: 0, thaad: 0, patriot: 0, battery: 0, radar: 0, reconsat: 0.8},
    track: {aegis: 0.7, thaad: 0.7, patriot: 0.7, battery: 0.7, radar: 0.9, reconsat: 0},
    aegis: {aegis: 1, thaad: 0.12, patriot: 0.12, battery: 0.12, radar: 0, reconsat: 0},
    thaad: {aegis: 0.12, thaad: 1, patriot: 0.12, battery: 0.12, radar: 0, reconsat: 0},
    impact: {aegis: 0.4, thaad: 0.4, patriot: 0.5, battery: 0.5, radar: 0, reconsat: 0},
    reply: {aegis: 0, thaad: 0, patriot: 0, battery: 0, radar: 0, reconsat: 0},
};
