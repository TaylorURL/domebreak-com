// An online match starts paused so everyone can load in. This says whether it is still paused at `now`,
// and how many whole seconds are left to show the players.
export function openingFreeze(now, until) {
    const remain = Math.max(0, until - now);
    return {paused: remain > 0, startsIn: Math.ceil(remain / 1000)};
}
