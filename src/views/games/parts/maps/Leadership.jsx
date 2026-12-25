import StatRows from "./StatRows.jsx";
import {leadershipStatus} from "../../../../models/worlds/World.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {shareOfPct} from "../../../../utils/formatting/FormatUtility.js";

// The bunker's leadership airlift: where the nation's command currently sits,
// and the two orders that move it.
export default function Leadership({w, mySlot, api, flash}) {
    const lead = leadershipStatus(w, mySlot);
    if (!lead) return null;
    const leadPct = (v) => shareOfPct(v, lead.total || 1);
    const sheltering = lead.mode === "shelter";
    const releasing = lead.mode === "release";
    const act = (fn) => {
        const r = fn();
        if (r?.error) flash(r.error, "err");
    };
    return (
        <div className="mt-3">
            <span className="db-kicker">National Leadership</span>
            <StatRows
                rows={[
                    ["Surviving", `${lead.pct}%`, lead.exposed ? "text-red" : undefined],
                    ["Sheltered", `${leadPct(lead.sheltered)}%`],
                    ["In Cities", `${leadPct(lead.atCity)}%`],
                    ["In Transit", `${leadPct(lead.inTransit)}%`],
                ]}
            />
            <div className="flex gap-1.5 mt-2.5">
                <button
                    className={cn("db-ibtn flex-1 min-w-0", sheltering && "on")}
                    disabled={!lead.exposed || sheltering || !lead.hasAirstrip}
                    title={
                        !lead.hasAirstrip
                            ? "Build an Airstrip to fly the evacuation."
                            : !lead.exposed
                              ? "No leaders are exposed in your cities."
                              : "Airlift exposed leaders into the bunker."
                    }
                    onClick={() => act(api.shelterLeadership)}
                >
                    {sheltering ? "Sheltering…" : "Shelter"}
                </button>
                <button
                    className={cn("db-ibtn flex-1 min-w-0", releasing && "on")}
                    disabled={lead.sheltered <= 0 || releasing || !lead.hasAirstrip}
                    title={
                        !lead.hasAirstrip
                            ? "Build an Airstrip to fly them back out."
                            : lead.sheltered <= 0
                              ? "No leadership is sheltered."
                              : "Fly sheltered leaders back out to your cities."
                    }
                    onClick={() => act(api.releaseLeadership)}
                >
                    {releasing ? "Releasing…" : "Release"}
                </button>
            </div>
            <p className="mt-2 mb-0 text-[11px] leading-[1.45] text-faint">
                Immune to all fire except a <span className="text-text">direct Thermonuclear strike</span>. Enemy
                infantry that capture the bunker decapitate you outright.
            </p>
        </div>
    );
}
