import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// Two-column label/value sheet: Inter labels over mono figures, the readout
// every instrument in the HUD shares.
export default function StatRows({rows, className}) {
    return (
        <div className={cn("grid grid-cols-2 gap-x-[14px] gap-y-[7px]", className)}>
            {rows.map(([label, value, valueClass], i) => (
                <div key={i} className="flex flex-col min-w-0">
                    <span className="text-[11px] text-faint leading-[1.3]">{label}</span>
                    <b className="font-mono tabular-nums text-[12.5px] font-semibold leading-[1.3] truncate">
                        <span className={cn("font-mono", valueClass)}>{value}</span>
                    </b>
                </div>
            ))}
        </div>
    );
}
