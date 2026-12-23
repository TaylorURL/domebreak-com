import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// The sheet a command screen opens in, standing on the command bar. `hidden` puts it away without losing its
// place, so a tab or a search is still there when it returns.
export default function Drawer({label, wide, short, hidden, children}) {
    return (
        <aside
            className={cn(
                "db-hud-panel db-hud-solid flex-col w-full overflow-hidden pointer-events-auto motion-safe:animate-[dbSheetIn_220ms_var(--ease-drawer)]",
                short ? "h-[min(342px,calc(100vh-372px))]" : "h-[min(430px,calc(100vh-372px))]",
                wide ? "max-w-[880px]" : "max-w-[640px]",
                hidden ? "hidden" : "flex",
            )}
            aria-label={label}
        >
            {children}
        </aside>
    );
}
