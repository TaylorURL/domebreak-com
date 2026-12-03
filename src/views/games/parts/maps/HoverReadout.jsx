import {useLayoutEffect, useRef} from "react";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {popoverCard} from "../../../../constants/styles/VariantConstants.js";
import {clamp} from "../../../../utils/math/MathUtility.js";

// A row is [label, value, className?, wide?]; `wide` spans both columns. The card is placed
// after layout, since its height is unknown until then; z-4 keeps it under the HUD.
export default function HoverReadout({x, y, header, rows, footer}) {
    const ref = useRef(null);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const {left, top} = placeNear(x, y, el.offsetWidth, el.offsetHeight);
        el.style.left = `${left}px`;
        el.style.top = `${top}px`;
    });
    return (
        <div
            ref={ref}
            className={cn(
                popoverCard(),
                "fixed left-0 top-0 z-4 w-max min-w-[212px] max-w-[252px] px-[13px] pt-0 pb-3",
            )}
            aria-hidden="true"
        >
            <div className="flex items-center gap-2 -mx-[13px] px-[13px] py-[9px] border-b border-hair text-[13.5px] font-semibold">
                {header}
            </div>
            {rows?.length > 0 && (
                <div className="grid grid-cols-2 gap-x-[14px] gap-y-[7px] mt-[11px]">
                    {rows.map(([label, value, valueClass, wide], i) => (
                        <div key={i} className={cn("flex flex-col min-w-0", wide && "col-span-2")}>
                            <span className="text-[11px] text-faint leading-[1.3]">{label}</span>
                            <b
                                className={cn(
                                    "font-mono tabular-nums text-[12.5px] font-semibold leading-[1.3] truncate",
                                    valueClass,
                                )}
                            >
                                {value}
                            </b>
                        </div>
                    ))}
                </div>
            )}
            {footer}
        </div>
    );
}

// The card stays between the top strip and the bottom HUD band. GAP is its distance from
// the cursor.
const TOP = 60;
const BOTTOM = 120;
const SIDE = 12;
const GAP = 18;

// The card goes right of and below the cursor, flipping left or up when it would run off,
// then is kept fully on screen.
function placeNear(x, y, w, h) {
    const vw = window.innerWidth,
        vh = window.innerHeight;
    let left = x + GAP;
    if (left + w > vw - SIDE) left = x - GAP - w;
    left = clamp(left, SIDE, Math.max(SIDE, vw - SIDE - w));
    const floor = vh - BOTTOM;
    let top = y - 14;
    if (top + h > floor) top = y + 14 - h;
    top = clamp(top, TOP, Math.max(TOP, floor - h));
    return {left, top};
}
