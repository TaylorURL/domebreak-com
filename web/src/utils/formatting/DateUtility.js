// Dates use the studio's time zone, not the reader's, so they look the same everywhere.
// The site has its own copy, separate from the game.
const STUDIO_ZONE = "America/Chicago";

// "Sep 15, 2026, 4:07 PM" — for a timestamp where the hour matters.
export function fmtDate(iso) {
    if (!iso) return "—";
    return new Date(iso).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: STUDIO_ZONE,
    });
}

// "Sep 2026" — for a "member since" line, where the day is noise.
export function monthYear(iso) {
    if (!iso) return "";
    return new Date(iso).toLocaleString("en-US", {month: "short", timeZone: STUDIO_ZONE, year: "numeric"});
}
