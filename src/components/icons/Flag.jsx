import {cn} from "../../utils/styles/ClassNameUtility.js";

// Flag from the flag-icons SVGs (emoji flags don't show on Windows); a bad code shows as text instead.
// Both carry `db-flag`, the class callers size it by.
export default function Flag({iso, className = "", style}) {
    const code = (iso || "").toLowerCase();
    if (code.length !== 2)
        return (
            <span
                className={cn(
                    "db-flag db-flag-x inline-grid place-items-center min-w-[22px] px-1 py-px border border-line bg-sunk font-mono text-[12px] tracking-[0.08em] text-faint rounded-sm",
                    className,
                )}
                style={style}
            >
                {(iso || "—").toUpperCase()}
            </span>
        );
    return <span className={cn("db-flag fi", `fi-${code}`, className)} style={style} />;
}
