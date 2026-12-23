// Seconds of game time until a missile lands, or null when it carries no flight figures. The flight runs at a
// steady speed, so what is left of the distance says it all.
export function secondsToImpact(p) {
    const left = (p.dist * (1 - p.progress)) / p.speed;
    return Number.isFinite(left) && left >= 0 ? left : null;
}

// Whose missile or blast it is, for its color, as the player sees it.
export function sideOfSlot(slot, mySlot, relations) {
    if (slot === mySlot) return "own";
    return relations?.[slot] === "ally" ? "ally" : "hostile";
}
