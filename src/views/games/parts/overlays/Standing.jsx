import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {standingOf} from "../../../../utils/formatting/FormatUtility.js";

// Used by every screen that shows a relation, so they always match. "eliminated" and
// "neutral" get no dot.
export default function Standing({rel, className}) {
    const s = standingOf(rel);
    return (
        <span className={cn("inline-flex items-center gap-[6px] text-[11.5px] whitespace-nowrap", s.tone, className)}>
            {s.led && <i className={cn("db-led", s.led)} aria-hidden="true" />}
            {s.label}
        </span>
    );
}
