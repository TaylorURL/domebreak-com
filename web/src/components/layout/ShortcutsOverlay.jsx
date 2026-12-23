import {useEffect} from "react";
import {X} from "lucide-react";
import {SHORTCUTS} from "../../utils/navigation/NavigationUtility.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {panel} from "../../constants/styles/VariantConstants.js";

const EXTRA = [
    {hint: "S", label: "Sign In / Account"},
    {hint: "?", label: "Toggle This Menu"},
    {hint: "Esc", label: "Close"},
];

function Kbd({children}) {
    return (
        <kbd className="inline-flex min-w-[28px] items-center justify-center border border-line-2 bg-sunk px-2 py-1 font-mono text-[11px] font-medium text-text">
            {children}
        </kbd>
    );
}

export default function ShortcutsOverlay({open, onClose}) {
    useEffect(() => {
        if (!open) return;
        const onKey = (e) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    if (!open) return null;
    return (
        <div className="db-fade-in fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div aria-hidden className="absolute inset-0 bg-scrim" onClick={onClose} />
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Keyboard shortcuts"
                className={cn(panel(), "db-pop-in w-[min(520px,94vw)] p-[26px]")}
            >
                <button
                    onClick={onClose}
                    aria-label="Close"
                    className="absolute right-[18px] top-[18px] flex h-[34px] w-[34px] items-center justify-center border border-line text-dim transition-[color,border-color] duration-[var(--dur-fast)] ease-out-db hover:border-line-2 hover:text-text"
                >
                    <X size={15} />
                </button>

                <header className="border-b border-hair pb-5">
                    <h2 className="text-[28px] font-semibold leading-[32px] tracking-[-0.015em] text-text">
                        Keyboard shortcuts
                    </h2>
                </header>

                <div className="mt-2">
                    {[...SHORTCUTS, ...EXTRA].map((s) => (
                        <div
                            key={s.hint}
                            className="flex items-center justify-between gap-4 border-t border-hair py-3 first:border-t-0"
                        >
                            <span className="text-[13.5px] text-dim">{s.label}</span>
                            <Kbd>{s.hint}</Kbd>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
