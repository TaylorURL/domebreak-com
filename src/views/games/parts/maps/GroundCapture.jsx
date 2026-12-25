import Meter from "../../../../components/stats/Meter.jsx";
import {annexableBySlot, atWar, haversine} from "../../../../models/worlds/World.js";
import {CAPTURE, NEUTRAL} from "../../../../constants/games/GameConstants.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {fmtPct} from "../../../../utils/formatting/FormatUtility.js";

// The nearest city this unit can take. Enemy cities are captured, faster when assaulted;
// neighboring neutral cities are annexed without a war.
export default function GroundCapture({unit, w, mySlot, api, teamColor}) {
    let city = null,
        best = Infinity,
        annex = false;
    for (const c of w.cities) {
        if (!c.alive || c.slot === unit.slot) continue;
        const isAnnex = !atWar(w, unit.slot, c.slot) && annexableBySlot(w, unit.slot, c, NEUTRAL.annexBorderKm);
        if (!atWar(w, unit.slot, c.slot) && !isAnnex) continue;
        const d = haversine(unit.lng, unit.lat, c.lng, c.lat);
        if (d <= CAPTURE.holdKm && d < best) {
            best = d;
            city = c;
            annex = isAnnex;
        }
    }
    if (!city)
        return (
            <div className="mt-3">
                <span className="db-kicker">Ground Capture</span>
                <p className="m-0 text-[11px] leading-[1.45] text-dim">
                    Move within {CAPTURE.holdKm} km of an enemy city to take its state, or a bordering neutral city to
                    annex it. Clear any garrison first. A nearby defender freezes it.
                </p>
            </div>
        );
    const holding = city.capture && city.capture.slot === unit.slot;
    const pct = fmtPct(holding ? city.capture.progress : 0);
    const assaulting = unit.targetId === city.id;
    return (
        <div className="mt-3">
            <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-faint">
                    {annex ? "Annexing" : "Capturing"} {city.state || city.name}
                </span>
                <b className="font-mono tabular-nums text-[11.5px] font-semibold">{pct}%</b>
            </div>
            <Meter
                frac={holding ? city.capture.progress : 0}
                color={teamColor(mySlot)}
                ariaLabel={annex ? "Annexation progress" : "Capture progress"}
                className="mb-2"
            />
            {annex ? (
                <p className="m-0 text-[11px] leading-[1.45] text-dim">
                    Hold this neutral city to annex its state, and its land becomes yours to build on. You don't need to
                    assault it; neutrals don't resist.
                </p>
            ) : (
                <button
                    className={cn("db-ibtn w-full", assaulting && "on")}
                    aria-pressed={assaulting}
                    title={
                        assaulting
                            ? "Ease off the assault. The capture continues at the normal hold pace."
                            : `Storm ${city.name}: capture roughly ${CAPTURE.assaultMult}× faster while your troops press the assault.`
                    }
                    onClick={() => api.commandAttack(unit.id, assaulting ? null : city.id)}
                >
                    {assaulting ? "Assaulting · Ease Off" : "Assault City"}
                </button>
            )}
        </div>
    );
}
