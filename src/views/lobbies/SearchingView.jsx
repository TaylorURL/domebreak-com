import {useEffect, useRef, useState} from "react";
import {
    cancelMatch,
    fetchMyQueue,
    heartbeatQueue,
    quickMatch,
    watchQueue,
} from "../../services/lobbies/LobbyService.js";
import {button, row, menuScreen, menuBg, menuInner, menuTitle} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";

const SEARCH_TIMEOUT_S = 120;
const HEARTBEAT_QUEUE_MS = 5000; // liveness ping cadence while searching (db-lobby stale window is 20s)

// Joins quick match itself, so App only switches screens. It watches the player's queue
// row, with a poll as backup, until it says 'matched'.
export default function SearchingView({onMatched, onCancel, reduceMotion, preQueued}) {
    const [elapsedS, setElapsedS] = useState(0);
    const [timedOut, setTimedOut] = useState(false);
    const [err, setErr] = useState(null);
    const [busy, setBusy] = useState(false);
    const matchedRef = useRef(false);
    const startedAtRef = useRef(null);

    const handleQueueRow = (row) => {
        if (matchedRef.current) return;
        if (row?.status === "matched" && row?.lobby_id) {
            matchedRef.current = true;
            onMatched?.(row.lobby_id);
        }
    };

    const enroll = async () => {
        setErr(null);
        setTimedOut(false);
        matchedRef.current = false;
        startedAtRef.current = Date.now();
        setElapsedS(0);
        if (preQueued) return; // party is already enrolled by db-party — just watch the queue
        const r = await quickMatch();
        if (r?.error) setErr(r.error);
    };

    useEffect(() => {
        enroll();
        const unsub = watchQueue(() => fetchMyQueue().then(handleQueueRow));
        // Tells db-lobby the player is still waiting, so their row isn't removed as stale.
        const beat = setInterval(() => {
            if (!matchedRef.current) heartbeatQueue();
        }, HEARTBEAT_QUEUE_MS);
        return () => {
            clearInterval(beat);
            unsub();
            // Leaving removes the player's row; db-lobby cleans up after a crash. Party
            // rows belong to the party flow, so they are left alone.
            if (!matchedRef.current && !preQueued) cancelMatch();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Counts the wait and gives up after a while with retry and cancel, so the player
    // isn't stuck forever.
    useEffect(() => {
        if (timedOut || matchedRef.current) return;
        const t = setInterval(() => {
            if (!startedAtRef.current) return;
            const s = Math.floor((Date.now() - startedAtRef.current) / 1000);
            setElapsedS(s);
            if (s >= SEARCH_TIMEOUT_S && !matchedRef.current) setTimedOut(true);
        }, 1000);
        return () => clearInterval(t);
    }, [timedOut]);

    const doCancel = async () => {
        if (busy) return;
        setBusy(true);
        await cancelMatch();
        setBusy(false);
        onCancel?.();
    };
    const doRetry = async () => {
        if (busy) return;
        setBusy(true);
        await cancelMatch();
        setBusy(false);
        enroll();
    };

    const mm = String(Math.floor(elapsedS / 60)).padStart(1, "0");
    const ss = String(elapsedS % 60).padStart(2, "0");

    return (
        <div className={menuScreen()}>
            <div className={menuBg()} />
            <div className={cn(menuInner(), "w-[min(420px,94vw)] text-center")}>
                <h1 className={menuTitle({sm: true})}>War Room</h1>
                {!timedOut ? (
                    <>
                        {/* Stops when either the game's or the OS's reduce-motion setting is on. */}
                        <div className="grid place-items-center my-5" aria-hidden="true">
                            <span className={cn("db-radar", reduceMotion && "still")}>
                                <i className="db-radar-spoke" />
                            </span>
                        </div>
                        <div role="status" aria-live="polite">
                            <p className="db-searching-label text-sm text-text m-0">Searching for commanders…</p>
                            <p
                                className="db-searching-elapsed font-mono tabular-nums text-xl font-semibold text-text mt-2"
                                aria-label={`Elapsed time ${mm} minutes ${ss} seconds`}
                            >
                                {mm}:{ss}
                            </p>
                        </div>
                        <div aria-live="assertive">
                            {err && (
                                <div className="db-friends-err text-danger bg-[rgba(224,87,79,0.12)] border border-danger py-2 px-3 text-[13px] mt-2.5 text-left rounded-sm">
                                    <p className="m-0">Matchmaking is unavailable right now. Try again in a moment.</p>
                                    {/* The raw server error is for bug reports, so it is one
                                        click away. */}
                                    <details className="mt-1.5">
                                        <summary className="cursor-pointer text-[12px] font-medium text-dim">
                                            Details
                                        </summary>
                                        <pre className="db-card-scroll m-0 mt-1.5 max-h-[96px] overflow-auto whitespace-pre-wrap font-mono text-[12px] leading-[1.5] text-faint select-text">
                                            {err}
                                        </pre>
                                    </details>
                                </div>
                            )}
                        </div>
                        <button
                            className={cn(button(), "block mt-4 mx-auto")}
                            disabled={busy}
                            onClick={doCancel}
                            aria-label="Cancel matchmaking search"
                        >
                            {busy ? "Cancelling…" : "Cancel"}
                        </button>
                    </>
                ) : (
                    <>
                        <p className="db-searching-label text-sm text-text m-0" role="status" aria-live="polite">
                            No commanders answered the call. Retry, or take the field solo.
                        </p>
                        <div className={row()}>
                            <button className={button({variant: "primary"})} disabled={busy} onClick={doRetry}>
                                {busy ? "Retrying…" : "Retry"}
                            </button>
                            <button
                                className={button()}
                                disabled={busy}
                                onClick={doCancel}
                                aria-label="Cancel matchmaking search"
                            >
                                Cancel
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
