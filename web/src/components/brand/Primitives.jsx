import {cn} from "../../utils/styles/ClassNameUtility.js";

// The DOME / BREAK logo, matching the game title. `stacked` puts DOME over BREAK for the
// hero; the default is one line.
export function Wordmark({className, stacked = false}) {
    if (stacked) {
        // Line height is on the inner spans, since tailwind-merge drops it from the outer
        // span when a text size is passed in.
        return (
            <span className={cn("block font-bold uppercase tracking-[0.09em]", className)}>
                <span className="block leading-[0.82] text-dim">DOME</span>
                <span className="block leading-[0.82] text-text">BREAK</span>
            </span>
        );
    }
    return (
        <span className={cn("font-bold uppercase leading-[0.92] tracking-[0.14em]", className)}>
            <span className="text-dim">DOME</span>
            <span className="text-text">BREAK</span>
        </span>
    );
}

// A small label with a dot over a heading. `tone` sets the dot; "live" blinks red, the
// others are steady.
export function Eyebrow({children, dot = true, tone = "accent", className}) {
    return (
        <div className={cn("inline-flex items-center gap-2 text-[12px] font-medium text-faint", className)}>
            {dot && <span className={cn("db-led", `db-led-${tone}`)} />}
            <span>{children}</span>
        </div>
    );
}
