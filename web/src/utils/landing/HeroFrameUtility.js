// The hero frame's box, shared by Hero.jsx's border and HeroDefenseScene's camera so map
// labels stay inside it. It starts where the dark area behind the text ends.
const COLUMN_END = 608;
const CONTAINER = 1400;
const FADE = 192;
const INSET = 32;
const TOP_PERCENT = 17;
const WIDTH = 620;
const HEIGHT = 470;

// The frame as CSS, for the element itself. Percentages resolve against the
// hero, which the frame is positioned in and the scene fills.
export const FRAME_STYLE = {
    left: `max(${COLUMN_END}px + max(0px, (100% - ${CONTAINER}px) / 2) + ${FADE}px, 100% - ${INSET + WIDTH}px)`,
    right: `${INSET}px`,
    top: `${TOP_PERCENT}%`,
};

// The box the hairline is drawn around, which keeps its proportions as the
// frame narrows.
export const FRAME_BOX_STYLE = {aspectRatio: `${WIDTH} / ${HEIGHT}`};

// The same box in pixels, for a hero `width` by `height`.
export function frameBox(width, height) {
    const left = Math.max(COLUMN_END + Math.max(0, (width - CONTAINER) / 2) + FADE, width - INSET - WIDTH);
    const right = width - INSET;
    const top = (height * TOP_PERCENT) / 100;
    return {left, top, right, bottom: top + ((right - left) * HEIGHT) / WIDTH};
}
