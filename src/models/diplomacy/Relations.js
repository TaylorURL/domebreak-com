// Counted, not cached, because relations can change several times in one tick.
// Imports nothing so the diplomacy modules that read it can't form an import cycle.

// Wars a nation is currently fighting.
export function warCount(n) {
    let k = 0;
    for (const s in n.relations) if (n.relations[s] === "war") k++;
    return k;
}

// Alliances a nation currently holds.
export function allyCount(n) {
    let k = 0;
    for (const s in n.relations) if (n.relations[s] === "ally") k++;
    return k;
}

// Is there a third nation both `a` and `b` are at war with? The shared enemy is
// what a coalition forms around.
export function sharesEnemy(a, b) {
    for (const s in a.relations) if (a.relations[s] === "war" && b.relations[s] === "war") return true;
    return false;
}
