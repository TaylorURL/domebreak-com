// The bottom stops above the event log so they never overlap. The background is solid so
// map labels don't show through the rows.
export default function Drawer({label, children}) {
    return (
        <aside
            className="absolute left-[72px] top-[52px] bottom-[128px] z-6 w-[392px] flex flex-col bg-panel-solid border-r border-b border-line pointer-events-auto motion-safe:animate-[dbRailIn_220ms_var(--ease-drawer)]"
            aria-label={label}
        >
            {children}
        </aside>
    );
}
