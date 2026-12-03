import {cn} from "../../utils/styles/ClassNameUtility.js";
import {clamp01} from "../../utils/math/MathUtility.js";

// A thin progress bar filled to `frac` (0..1), blue by default. Pass `fillClass` or `color` only when the
// color means something, and a height class in `className` to change its height.
export default function Meter({frac, fillClass = "bg-accent", color, className, ariaLabel}) {
    const pct = clamp01(frac || 0) * 100;
    return (
        <div
            role="progressbar"
            aria-label={ariaLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
            className={cn("h-[4px] overflow-hidden bg-line", className)}
        >
            <i
                className={cn("block h-full transition-[width] duration-200 ease-out-db", !color && fillClass)}
                style={color ? {width: `${pct}%`, background: color} : {width: `${pct}%`}}
            />
        </div>
    );
}
