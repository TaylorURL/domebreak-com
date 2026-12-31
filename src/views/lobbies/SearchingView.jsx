import {useEffect, useRef, useState} from "react";
import {
    cancelMatch,
    fetchMyQueue,
    heartbeatQueue,
    leaveLobby,
    quickMatch,
    watchQueue,
} from "../../services/lobbies/LobbyService.js";
import {button, row, menuScreen, menuBg, menuInner, menuTitle} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";

const SEARCH_TIMEOUT_S = 120;
const HEARTBEAT_QUEUE_MS = 5000; // liveness ping cadence while searching (db-lobby stale window is 20s)
const CANCEL_WAIT_MS = 3000;

// Waits for the call, but never longer than CANCEL_WAIT_MS, so a lost reply can't hold the player here.
const waitBriefly = (call) => Promise.race([call, new Promise((r) => setTimeout(r, CANCEL_WAIT_MS))]);

// The cancel leaves a player who was matched first in their seat, so that seat is given back. `isHere` turns false
// once the player has moved on, when leaving could cost them a newer seat.
async function giveBackSeat(isHere) {
    const row = await fetchMyQueue();
    if (isHere() && (row === undefined || row?.status === "matched")) await leaveLobby();
}

// Joins quick match itself, so App only switches screens. It watches the player's queue
// row, with a poll as backup, until it says 'matched'.
export default function SearchingView({onMatched, onCancel, reduceMotion, preQueued}) {
    const [elapsedS, setElapsedS] = useState(0);
    const [timedOut, setTimedOut] = useState(false);
    const [err, setErr] = useState(null);
    const [busy, setBusy] = useState(false);
    const matchedRef = useRef(false);
    const cancelledRef = useRef(false);
    const startedAtRef = useRef(null);
    const joinRef = useRef(null);

    const handleQueueRow = (row) => {
        if (matchedRef.current || cancelledRef.current) return;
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
        joinRef.current = enroll();
        const unsub = watchQueue(() => fetchMyQueue().then(handleQueueRow));
        // Tells db-lobby the player is still waiting, so their row isn't removed as stale.
        const beat = setInterval(() => {
            if (!matchedRef.current && !cancelledRef.current) heartbeatQueue();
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
        // A match found from here on is not entered.
        cancelledRef.current = true;
        // Order matters: a join still on its way would queue the player again after the cancel.
        await waitBriefly(joinRef.current);
        await cancelMatch();
        let here = true;
        await waitBriefly(giveBackSeat(() => here));
        here = false;
        setBusy(false);
        onCancel?.();
    };
    const doRetry = async () => {
        if (busy) return;
        setBusy(true);
        await cancelMatch();
        setBusy(false);
        joinRef.current = enroll();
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
                                <div className="db-friends-err text-danger bg-[rgba(224,87,79,0.12)] border border-danger py-2 px-3 text-[12.5px] mt-2.5 text-left">
                                    <p className="m-0">Matchmaking is unavailable right now. Try again in a moment.</p>
                                    {/* The raw server error is for bug reports, so it is one
                                        click away. */}
                                    <details className="mt-1.5">
                                        <summary className="cursor-pointer text-[11px] font-medium text-dim">
                                            Details
                                        </summary>
                                        <pre className="db-card-scroll m-0 mt-1.5 max-h-[96px] overflow-auto whitespace-pre-wrap font-mono text-[10.5px] leading-[1.5] text-faint select-text">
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
