// Each game-second is thirty in-game minutes. Every in-game date goes through here
// so they all match.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SEC_PER_GS = 1800;
const EPOCH = Date.UTC(2026, 0, 1);

const pad = (n) => String(n).padStart(2, "0");

// The date and the 24-hour clock at a given game time.
export function gameDate(t) {
    const d = new Date(EPOCH + (t || 0) * SEC_PER_GS * 1000);
    return {
        date: `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`,
        time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
    };
}

// Just the clock, for a log line's stamp.
export function gameTime(t) {
    return gameDate(t).time;
}
