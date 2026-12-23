import {headline} from "../../../../utils/news/NewsHeadlineUtility.js";
import {gameTime} from "../../../../utils/formatting/GameClockUtility.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// How many lines the corner log shows. The Log drawer holds the rest.
const SHOWN = 3;

// The corner log: the last three things that happened, newest first, each with
// the clock it happened at and a mark that reads red when it was a war event.
export default function EventLog({world, mySlot}) {
    const rows = [];
    for (let i = world.events.length - 1; i >= 0 && rows.length < SHOWN; i--) {
        const e = world.events[i];
        const h = headline(e, world, mySlot);
        if (h) rows.push({id: e.id, t: e.t, ...h});
    }

    return (
        <div
            className="relative w-(--db-side) flex flex-col gap-[7px] pointer-events-auto rounded-md px-2 py-[6px] -mx-2 -my-[6px] bg-[linear-gradient(90deg,rgba(4,6,11,0.72)_60%,rgba(4,6,11,0))]"
            aria-label="Event log"
            aria-live="polite"
        >
            {rows.length === 0 && <div className="text-[12px] text-faint">No activity to report yet.</div>}
            {rows.map((r) => (
                <div
                    key={r.id}
                    className={cn(
                        "flex items-center gap-2 text-[12px] leading-tight",
                        r.tone === "danger" ? "text-text" : "text-dim",
                    )}
                >
                    <span className="min-w-[34px] text-[12px] tabular-nums text-dim">{gameTime(r.t)}</span>
                    <i className={cn("db-mark", r.tone === "danger" && "war")} aria-hidden="true" />
                    <span className="min-w-0 truncate">{r.text}</span>
                </div>
            ))}
        </div>
    );
}
