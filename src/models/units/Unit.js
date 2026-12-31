// The one gate for strike orders, shared by the plan solver, commandAttack and the fire phase.
// Offense units pass, and others can opt in with `canAttack`; an unknown def returns false.
export function isAttacker(def) {
    return !!def && (def.kind === "offense" || def.canAttack === true);
}
