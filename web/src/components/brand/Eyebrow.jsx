import {cn} from "../../utils/styles/ClassNameUtility.js";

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
