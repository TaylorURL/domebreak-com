import Icon from "../../../components/icons/Icon.jsx";
import {cn} from "../../../utils/styles/ClassNameUtility.js";

// Ready tally + your-ready state + live activity feed.
export default function LobbyReadiness({members, me, ready, readyCount, allReady, starting, statusLine, feed}) {
    return (
        <div className="pointer-events-none mb-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-faint">Ready</span>
                <span className={cn("font-mono tabular-nums text-[12px]", allReady ? "text-text" : "text-dim")}>
                    {readyCount} / {members.length}
                </span>
            </div>
            <div className="flex gap-1" aria-hidden="true">
                {members.map((m) => {
                    const r = me?.id === m.userId ? ready : !!m.ready;
                    return (
                        <div
                            key={m.userId ?? m.slot}
                            className={cn(
                                "h-[6px] flex-1 transition-colors duration-[var(--dur)] motion-reduce:transition-none",
                                r ? "bg-accent" : "bg-line",
                            )}
                        />
                    );
                })}
            </div>
            <span
                className={cn(
                    "self-start inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-1 border transition-colors duration-[var(--dur-fast)]",
                    ready ? "text-text border-accent bg-accent-soft" : "text-faint border-line",
                )}
            >
                {ready && <Icon name="check" size={10} strokeWidth={2.4} />}
                {ready ? "You are ready" : "You are not ready"}
            </span>
            <span
                className={cn("text-[12px] leading-snug", starting || allReady ? "text-text" : "text-dim")}
                role="status"
                aria-live="polite"
            >
                {statusLine}
            </span>
            {feed.length > 0 && (
                <div
                    className="db-scroll max-h-[84px] overflow-y-auto flex flex-col gap-[2px] font-mono text-[11px] text-faint pr-1"
                    aria-live="polite"
                    aria-label="Lobby activity"
                >
                    {feed.map((f) => (
                        <span key={f.id} className="animate-[dbRowIn_200ms_var(--ease-out)_both]">
                            &rsaquo; {f.t}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
