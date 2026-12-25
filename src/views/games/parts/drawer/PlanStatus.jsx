import Icon from "../../../../components/icons/Icon.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {button} from "../../../../constants/styles/VariantConstants.js";

// What the active plan would do right now, the control that arms or fires it, and why it can't.
export default function PlanStatus({active, bp, solved, munitions}) {
    const armed = !!active?.armed;
    // A plan with attackers and targets can be armed without a war. It waits and fires once
    // a valid target exists.
    const canArm = !!active && active.attackerTypes.length > 0 && active.targetTypes.length > 0;
    // A ONE-SHOT strike still needs something to fire at right now.
    const canFire = !!solved && solved.firing > 0;
    // Explains what the plan is (or isn't) doing under the Arm/Execute control.
    const reason =
        !active || !solved
            ? null
            : active.attackerTypes.length === 0
              ? "Pick one or more attacker unit types."
              : active.targetTypes.length === 0
                ? "Pick one or more target types."
                : solved.attackerCount === 0
                  ? "You own no units of the selected types yet. Arm it now and it fires once you build them."
                  : solved.targetsLive === 0
                    ? active.mode === "standing"
                        ? "No active wars yet. Arm this plan and it engages the moment you go to war."
                        : "No active wars yet. A one-shot strike needs a nation you're at war with."
                    : solved.firing === 0
                      ? "No attackers in range. Widen the engagement range or choose nearer targets."
                      : null;

    return (
        <div className="flex flex-col gap-2 px-4 py-3">
            <div className="text-[11.5px] text-dim leading-[1.5]">
                <span className="inline-flex items-center gap-[6px] font-mono text-text">
                    <i className={cn("db-led", solved.firing > 0 ? "db-led-ok" : "text-faint")} aria-hidden="true" />
                    {solved.firing} firing
                </span>
                {solved.idle.length > 0 && <span className="text-faint"> · {solved.idle.length} idle</span>}
                {solved.outOfRange.length > 0 && (
                    <span className="text-faint"> · {solved.outOfRange.length} out of range</span>
                )}
                <span className="text-faint">
                    {" "}
                    · {solved.targetsCovered}/{solved.targetsLive} targets covered
                </span>
                {solved.volleysToClear != null && (
                    <span className="text-faint">
                        {" "}
                        · ~{solved.volleysToClear} {solved.volleysToClear === 1 ? "volley" : "volleys"} to clear
                    </span>
                )}
            </div>
            {active.mode === "standing" ? (
                <button
                    onClick={() => bp.patchPlan(active.id, {armed: !armed})}
                    disabled={!canArm && !armed}
                    className={cn(button({variant: armed ? "danger" : "primary"}), "w-full")}
                >
                    <Icon name={armed ? "stop" : "play"} size={13} />
                    {armed ? "Disarm" : "Arm Plan"}
                </button>
            ) : (
                <button
                    onClick={() => bp.executePlan(active.id)}
                    disabled={!canFire}
                    className={cn(button({variant: "primary"}), "w-full")}
                >
                    <Icon name="bolt" size={13} />
                    Execute Strike
                </button>
            )}
            {armed
                ? solved.firing === 0 && (
                      <p className="m-0 text-[11px] text-dim leading-[1.4]">
                          Armed and standing by. It engages automatically once a valid target is in play.
                      </p>
                  )
                : reason && <p className="m-0 text-[11px] text-dim leading-[1.4]">{reason}</p>}
            {/* Warns about missing warheads once the plan fires, unless
                Auto-build is already making them. */}
            {munitions &&
                munitions.want > 0 &&
                (munitions.short > 0 ? (
                    <p className="m-0 text-[11px] text-text leading-[1.4]">
                        Munitions: short {munitions.short} of {munitions.want} warheads
                        {active.autoBuild ? ". Auto-build is topping up." : ". Turn on Auto-build or produce them."}
                    </p>
                ) : (
                    <p className="m-0 text-[11px] text-good leading-[1.4]">
                        Munitions ready, {munitions.want} warheads on hand.
                    </p>
                ))}
        </div>
    );
}
