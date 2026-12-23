// Every event of the match so far. The rules keep only the latest few dozen, so a long war would forget its
// own beginning.
import {useRef} from "react";

const KEEP = 600;

export function useEventHistory(w) {
    const ref = useRef({world: null, events: [], seen: new Set()});
    const h = ref.current;
    if (h.world !== w) ref.current = {world: w, events: [], seen: new Set()};
    const {events, seen} = ref.current;
    for (const e of w.events) {
        if (seen.has(e.id)) continue;
        seen.add(e.id);
        events.push(e);
    }
    if (events.length > KEEP) for (const e of events.splice(0, events.length - KEEP)) seen.delete(e.id);
    return events;
}
