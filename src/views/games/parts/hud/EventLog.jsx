import {feedRows} from "../../../../utils/news/NewsHeadlineUtility.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// More rows than the tallest column holds; the rest is cut off at the bottom. The Log tab has them all.
const SHOWN = 24;

// The latest events, newest first. Whatever happened to the player reads red.
export default function EventLog({world, events, mySlot, onFocus}) {
    // The same line over and over, like a salvo's launches, reads as one with a count.
    const rows = [];
    for (const r of feedRows(world, mySlot, SHOWN * 2, events)) {
        const last = rows[rows.length - 1];
        if (last?.text === r.text) last.n++;
        else rows.push({...r, n: 1});
    }

    return (
        <section
            className="h-full flex flex-col bg-panel pointer-events-auto overflow-hidden"
            aria-label="Event log"
            aria-live="polite"
        >
            <h3 className="flex-none m-0 px-3 pt-3 pb-2 font-cond text-[14px] font-semibold leading-none">
                Latest Events
            </h3>
            {rows.length === 0 && <p className="m-0 px-3 text-[12px] text-faint">No activity to report yet.</p>}
            {rows.map((r) => (
                <button
                    type="button"
                    key={r.id}
                    disabled={!r.focus}
                    onClick={() => onFocus?.(r.focus)}
                    className={cn(
                        "flex-none flex items-start gap-[10px] w-full px-3 py-[5px] text-left text-[13px] leading-[18px] enabled:hover:bg-bg-2 disabled:cursor-default focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]",
                        r.tone === "danger" ? "text-text" : "text-dim",
                    )}
                >
                    <span className="flex-none w-[38px] font-mono text-[12px] font-medium tabular-nums text-faint">
                        {r.clock}
                    </span>
                    <i className={cn("db-mark mt-[6px]", r.tone === "danger" && "war")} aria-hidden="true" />
                    <span className="flex-1 min-w-0">{r.text}</span>
                    {r.n > 1 && <span className="flex-none font-mono text-[12px] text-faint">×{r.n}</span>}
                </button>
            ))}
        </section>
    );
}
