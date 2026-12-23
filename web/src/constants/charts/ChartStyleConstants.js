// Colors the chart paints with. A canvas cannot read the stylesheet's values cheaply every frame, so they are kept here;
// the ones that also appear on the page match web/src/styles/index.css.
export const CHART = {
    sea: "#14202d",
    contour: "#1f3143",
    grid: "rgba(158, 190, 224, 0.09)",
    gridText: "#8fa1b6",
    ring: "rgba(158, 190, 224, 0.24)",
    land: "#0b1118",
    coast: "#33465c",
    border: "#1d2938",
    state: "rgba(127, 165, 255, 0.16)",
    home: "#13254d",
    homeLine: "#4d78d6",
    ally: "#0f1c2b",
    allyHatch: "rgba(95, 168, 255, 0.2)",
    allyLine: "#476a93",
    rival: "#2b1417",
    rivalLine: "#87403d",
    cityHome: "rgba(170, 194, 240, 0.6)",
    cityAlly: "rgba(150, 180, 214, 0.45)",
    cityRival: "rgba(226, 150, 145, 0.5)",
    text: "#f4f4f4",
    dim: "#a8b1bd",
    cyan: "#9ecbff",
    own: "#7fa5ff",
    red: "#e0574f",
    redText: "#ff8b83",
    plate: "rgba(5, 8, 12, 0.82)",
};

export const CHART_FONT = '"Plex Mono", ui-monospace, Menlo, monospace';
export const CHART_LABEL_FONT = '"Plex Condensed", "Arial Narrow", sans-serif';
