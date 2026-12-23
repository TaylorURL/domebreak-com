import {useState} from "react";
import {menuButton} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";

// Error screen for a failed or dropped online connection, with the details and a Copy button for bug reports.
// Passing onRetry adds a Retry button.
export default function NetErrorOverlay({title, message, details, onRetry, onDismiss}) {
    const [copied, setCopied] = useState(false);

    const clip = [title, message, details].filter(Boolean).join("\n\n");
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(clip);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch {
            // If clipboard access is denied, copy through a temporary textarea instead.
            try {
                const ta = document.createElement("textarea");
                ta.value = clip;
                ta.style.position = "fixed";
                ta.style.opacity = "0";
                document.body.appendChild(ta);
                ta.select();
                document.execCommand("copy");
                document.body.removeChild(ta);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
            } catch {
                /* give up quietly */
            }
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 grid place-items-center p-6 bg-[rgba(0,0,0,0.76)] pointer-events-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="db-neterror-title"
        >
            <div className="db-card-scroll relative w-[min(560px,94vw)] max-h-[86vh] overflow-y-auto grid gap-3 px-7 py-[24px] border border-danger bg-panel-2 text-text motion-safe:animate-[dbPop_220ms_var(--ease-out)] rounded-sm">
                <div
                    id="db-neterror-title"
                    className="text-danger text-[20px] font-semibold tracking-[-0.01em] text-center flex items-center justify-center gap-2.5"
                >
                    <span className="db-led db-led-live" />
                    {title}
                </div>
                {message && <p className="text-center text-[13px] text-dim m-0">{message}</p>}
                {details && (
                    <pre className="db-card-scroll text-left text-[12px] leading-[1.55] text-faint bg-sunk border border-line p-3 overflow-auto max-h-[240px] whitespace-pre-wrap font-mono select-text rounded-sm">
                        {details}
                    </pre>
                )}
                <div className="flex gap-2 justify-center flex-wrap mt-2">
                    <button className={menuButton()} onClick={copy} aria-live="polite">
                        {copied ? "Copied" : "Copy Error"}
                    </button>
                    {onRetry && (
                        <button className={cn(menuButton({variant: "primary"}))} onClick={onRetry}>
                            Retry
                        </button>
                    )}
                    <button className={menuButton()} onClick={onDismiss}>
                        Return to Menu
                    </button>
                </div>
            </div>
        </div>
    );
}
