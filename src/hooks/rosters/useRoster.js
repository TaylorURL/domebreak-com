import {useMemo} from "react";

// A seat is human when a non-bot roster row claims it. Use this, not `isAi`, which flips to AI while a
// player is still joining or reconnecting.
export function useRoster(players) {
    return useMemo(() => {
        const usernameOf = new Map();
        const humanSlots = new Set();
        for (const p of players || []) {
            usernameOf.set(p.slot, p.username);
            if (!p.isBot) humanSlots.add(p.slot);
        }
        return {usernameOf, humanSlots, isHuman: (slot) => humanSlots.has(slot)};
    }, [players]);
}
