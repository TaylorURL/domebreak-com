// Slides out beside the dock and stops above the command deck, so neither is ever covered.
export default function Drawer({label, children}) {
    return (
        <aside
            className="db-hud-panel absolute right-[88px] top-[72px] bottom-[196px] z-6 w-[392px] max-[1359px]:w-[356px] flex flex-col overflow-hidden pointer-events-auto motion-safe:animate-[dbSlideIn_220ms_var(--ease-drawer)]"
            aria-label={label}
        >
            {children}
        </aside>
    );
}
