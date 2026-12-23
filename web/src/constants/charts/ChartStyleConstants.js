// Colors the chart paints with. A canvas cannot read the stylesheet's values cheaply every frame, so they are kept here.
// Land, sea and borders are the game's own map as it looks on screen.
export const CHART = {
    sea: "#14202d",
    contour: "#22384b",
    grid: "rgba(158, 190, 224, 0.1)",
    gridText: "#9fb1c6",
    ring: "rgba(158, 190, 224, 0.26)",
    land: "#1d2731",
    coast: "#4a6079",
    border: "#33445a",
    state: "rgba(126, 166, 255, 0.2)",
    home: "#203563",
    homeLine: "rgba(126, 166, 255, 0.62)",
    ally: "#22384d",
    allyHatch: "rgba(95, 168, 255, 0.22)",
    allyLine: "rgba(95, 168, 255, 0.55)",
    rival: "#4c2c2f",
    rivalLine: "rgba(217, 103, 95, 0.62)",
    cityHome: "rgba(219, 231, 255, 0.7)",
    cityAlly: "rgba(185, 216, 255, 0.5)",
    cityRival: "rgba(255, 201, 195, 0.6)",
    text: "#f4f4f4",
    dim: "#a8b1bd",
    cyan: "#9ecbff",
    red: "#e0574f",
    redText: "#ff8b83",
    plate: "rgba(5, 8, 12, 0.86)",
};

// Missile and interceptor tracks, as the game draws them (src/components/maps/SkyLayer.jsx): `mark` is the missile, the
// path ahead and the clock's edge, and each list runs from the nose to the tail. An interceptor leaves no smoke.
export const TRACK = {
    own: {core: "#dbe7ff", smoke: "#3d76ff", mark: "#3d76ff"},
    hostile: {core: "#ffc9c3", smoke: "#e0574f", mark: "#e0574f"},
    int: {core: "#e2f0ff", smoke: "#9ecbff", mark: "#9ecbff"},
};
export const TRACK_BANDS = {
    smokeWidth: [0.62, 2.4, 4.17],
    coreWidth: [0.92, 0.58, 0.25],
    missile: {smoke: [0.62, 0.42, 0.2], core: [0.9, 0.55, 0.22]},
    interceptor: {smoke: null, core: [1, 0.8, 0.4]},
};

export const CHART_FONT = '"Plex Mono", ui-monospace, Menlo, monospace';
export const CHART_LABEL_FONT = '"Plex Condensed", "Arial Narrow", sans-serif';
