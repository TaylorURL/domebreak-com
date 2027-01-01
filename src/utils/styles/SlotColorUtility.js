import {SLOT_COLOR} from "../../constants/games/GameConstants.js";

// Slots past 15 get evenly spread hues at the same soft tone. Orange to yellow is swapped for blue,
// because at this tone those hues come out khaki and gold.
const COLOR_S = 32,
    COLOR_L = 64;
const GOLD_BAND = [20, 70];

export function colorForSlot(slot) {
    const hand = SLOT_COLOR[slot];
    if (hand) return hand;
    let hue = (slot * 137.508) % 360;
    if (hue >= GOLD_BAND[0] && hue < GOLD_BAND[1]) hue += 180;
    return `hsl(${hue.toFixed(1)}, ${COLOR_S}%, ${COLOR_L}%)`;
}
