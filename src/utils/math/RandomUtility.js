// Most helpers take a 0..1 sample instead of drawing one, so the caller picks the random
// source and whether results repeat.

// Map a 0..1 sample onto [min, min + span).
export function randRange(sample01, min, span) {
    return min + sample01 * span;
}

// Signed uniform sample in (-span/2, +span/2) — the `(sample - 0.5) * span`
// idiom used for MIRV aim scatter and AI placement wobble.
export function jitter(sample01, span) {
    return (sample01 - 0.5) * span;
}

// Pick from [item, weight] pairs with one `rng` call. Returns null for an empty list and
// the last item when the weights sum to zero or less.
export function weightedPick(entries, rng) {
    if (!entries || entries.length === 0) return null;
    let total = 0;
    for (const [, w] of entries) total += w;
    if (total <= 0) return entries[entries.length - 1][0];
    let r = rng() * total;
    for (const [item, w] of entries) {
        r -= w;
        if (r <= 0) return item;
    }
    return entries[entries.length - 1][0];
}
