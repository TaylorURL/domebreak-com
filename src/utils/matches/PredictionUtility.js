// Merges the host's snapshots with what this player's own game has already shown them.

// Copies the snapshot into the same object: missing keys are removed and mySlot is set again.
export function absorb(target, snapshot, mySlot) {
    for (const k of Object.keys(target)) {
        if (!(k in snapshot)) delete target[k];
    }
    Object.assign(target, snapshot);
    target.mySlot = mySlot;
}

// Commands the host hasn't applied yet are replayed on each snapshot so actions don't
// flicker back. Unconfirmed ones expire after PREDICT_TTL_MS, or replayed buys drain points.
export const PREDICT_TTL_MS = 1200; // real time, not a snapshot count, since snapshot rates vary

export function reconcile(client, ack, now = Date.now()) {
    client._pending = client._pending.filter((c) => (ack == null || c.seq > ack) && c.exp > now);
    client._reapply?.();
}
