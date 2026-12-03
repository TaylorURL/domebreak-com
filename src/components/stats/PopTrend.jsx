import {fmtPop} from "../../utils/formatting/FormatUtility.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import Icon from "../icons/Icon.jsx";

// A small up arrow when a population is growing, shown as a percent per minute when given rate and base.
// Pass up and title for just the arrow with a custom tooltip. Shows nothing when the population isn't growing.
export default function PopTrend({rate, base, up, title, label = false, className}) {
    let pctMin = null;
    if (rate > 0 && base > 0) {
        pctMin = ((rate * 60) / base) * 100;
        if (pctMin < 0.05) return null; // below rounding — reads as flat, so stay silent
    } else if (!up) {
        return null;
    }
    const tip =
        title ||
        (pctMin != null
            ? `Population growing +${fmtPop(rate * 60)}/min (+${pctMin.toFixed(1)}%/min)`
            : "Population growing");
    return (
        <span
            className={cn("inline-flex items-center gap-[2px] leading-none text-dim", className)}
            title={tip}
            aria-label={tip}
        >
            <Icon name="trend-up" size={9} />
            {label && pctMin != null && <span className="font-mono tabular-nums">+{pctMin.toFixed(1)}%/min</span>}
        </span>
    );
}
