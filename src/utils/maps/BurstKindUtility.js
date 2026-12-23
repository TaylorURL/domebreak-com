// Which burst a strike gets. Hit events don't name the warhead, so this remembers the missiles in flight and
// matches a hit to the one that has just come down on that target.
const KIND_OF = {cluster: "cluster", hgv: "hyper", thermo: "thermo", thermomirv: "thermo"};

export function createBurstReader() {
    let flying = new Map(); // projectile id -> {slot, targetId, kind}
    let landed = [];
    return {
        // Call once per tick, before kindOf.
        read(projectiles = []) {
            const now = new Map();
            for (const p of projectiles)
                now.set(p.id, flying.get(p.id) || {slot: p.slot, targetId: p.targetId, kind: KIND_OF[p.warhead]});
            landed = [];
            for (const [id, p] of flying) if (!now.has(id)) landed.push(p);
            flying = now;
        },
        // The plain burst for anything a missile didn't strike directly.
        kindOf(e) {
            return landed.find((p) => p.targetId === e.cityId && p.slot === e.slot)?.kind || e.type;
        },
    };
}
