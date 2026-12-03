// Turns wants into an ordered buy list that fits the points, reserves and minimum income. A must-have
// (urgency >= BLOCK_URGENCY) stops cheaper buys until it can be paid for.
import {ECONOMY, UNITS, WARHEADS} from "../../../constants/games/GameConstants.js";
import {BLOCK_URGENCY} from "../doctrines/DoctrineWants.js";
import {BUDGET, THINK} from "../../../constants/ai/AITuningConstants.js";

const itemCost = (it) => (it.kind === "ammo" ? WARHEADS[it.type]?.prodCost || 0 : UNITS[it.type]?.cost || 0);
// Budget only ever plans for AI nations, which pay the reduced upkeep rate — so
// the marginal-upkeep projection that gates the net-income floor uses it too.
const itemUpkeep = (it) => (it.kind === "ammo" ? 0 : (UNITS[it.type]?.upkeep || 0) * ECONOMY.aiUpkeepMult);
const isIndustry = (it) => it.kind === "unit" && UNITS[it.type]?.kind === "industry";

// wants arrive urgency-sorted from mergedWants. Returns {buys, needScrap}.
export function buildBuyPlan(frame, wants) {
    const deficit = frame.me.net < 0;
    // Scrap on a large deficit, or on any deficit when too broke to build a factory; otherwise a broke
    // nation stays stuck.
    const needScrap = frame.me.net < BUDGET.scrapMinNet || (deficit && frame.me.points < BUDGET.brokePoints);
    let points = frame.me.points;
    let net = frame.me.net;
    const buys = [];
    for (const item of wants) {
        if (buys.length >= THINK.queueMax) break;
        // In deficit only industry may queue (queueUnit enforces the same rule);
        // everything else waits for the recovery.
        if (deficit && !isIndustry(item)) continue;
        const cost = itemCost(item);
        if (cost <= 0) continue;
        if (points < cost + (item.reserve || 0)) {
            // A must-have holds the treasury: nothing cheaper and less urgent may
            // drain the points it is saving toward.
            if (item.urgency >= BLOCK_URGENCY) break;
            continue;
        }
        // Income after this buy must stay above the floor and the item's own minNet.
        const projNet = net - itemUpkeep(item);
        if (!isIndustry(item)) {
            if (projNet < BUDGET.minNet) continue;
            if (item.minNet != null && projNet < item.minNet) continue;
        }
        buys.push({kind: item.kind, type: item.type});
        points -= cost;
        net = projNet;
    }
    return {buys, needScrap};
}
