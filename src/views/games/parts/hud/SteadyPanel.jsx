import {memo} from "react";

const TICKS = 4;
const beat = (p) => Math.floor((p.tick + p.turn) / TICKS);

// Redraws a HUD panel once every TICKS match ticks. The match re-renders about 30 times a second so units move
// smoothly; figures and buttons are read, and eight times a second is plenty. A change to `now` shows at once.
// `turn` spreads the panels over different ticks, so they don't all redraw in one frame.
const SteadyPanel = memo(
    ({children}) => children,
    (a, b) => a.now === b.now && beat(a) === beat(b),
);

export default SteadyPanel;
