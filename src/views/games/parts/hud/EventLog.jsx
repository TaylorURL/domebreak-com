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
            className="db-hud-panel relative w-full flex flex-col gap-[7px] px-3 py-[10px] pr-4 pointer-events-auto"
            aria-label="Event log"
            aria-live="polite"
        >
            {rows.length === 0 && <div className="text-[12px] text-faint">No activity to report yet.</div>}
            {rows.map((r) => (
                <div
                    key={r.id}
                    className={cn(
                        "flex items-baseline gap-2 text-[13px] leading-[16px]",
                        r.tone === "danger" ? "text-text" : "text-dim",
                    )}
                >
                    <span className="min-w-[34px] font-mono text-[12px] font-medium text-faint">{gameTime(r.t)}</span>
                    <i className={cn("db-mark self-start mt-[6px]", r.tone === "danger" && "war")} aria-hidden="true" />
                    <span className="min-w-0 line-clamp-2">{r.text}</span>
                </div>
            ))}
        </div>
    );
}
