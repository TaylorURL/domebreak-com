// Sends each change at once. When an earlier change is saved after a newer one, the newest is sent again, so the
// last one made is the one kept. `onFail` runs when the newest change isn't saved.
import {useCallback, useEffect, useRef} from "react";

export function useLatestSend(send, onFail) {
    const callsRef = useRef({made: 0, saved: 0, newest: null, open: true});
    const latest = useRef({send, onFail});
    useEffect(() => {
        latest.current = {send, onFail};
    });
    // After leaving, a repeat could reach the next lobby.
    useEffect(() => {
        const calls = callsRef.current;
        calls.open = true;
        return () => {
            calls.open = false;
        };
    }, []);

    return useCallback((value) => {
        const calls = callsRef.current;
        const push = async (change) => {
            const turn = ++calls.made;
            calls.newest = change;
            const r = await Promise.resolve(latest.current.send(change)).catch(() => ({error: "failed"}));
            if (!calls.open) return;
            if (r?.error) {
                if (turn === calls.made) latest.current.onFail();
            } else if (turn > calls.saved) {
                calls.saved = turn;
            } else {
                await push(calls.newest);
            }
        };
        return push(value);
    }, []);
}
