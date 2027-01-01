import {HOTBAR} from "../../constants/hotbar/HotbarConstants.js";

// The 1-based key a unit type is bound to on the deck, or null when it has no
// slot. The Build drawer reads this to badge its tiles.
export function hotbarKeyOf(type) {
    const i = HOTBAR.findIndex((s) => s.type === type);
    return i < 0 ? null : i + 1;
}
