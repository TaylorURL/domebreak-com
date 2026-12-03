// Picks the best-scoring doctrine, then adds extras like FirstStrike or Space at lower weight.
// A new doctrine needs one file and one line here.
import {DOCTRINE} from "../../../constants/ai/AITuningConstants.js";
import {expansionWants, wantList} from "./DoctrineWants.js";
import turtle from "./TurtleDoctrine.js";
import balanced from "./BalancedDoctrine.js";
import projection from "./ProjectionDoctrine.js";
import steamroller from "./SteamrollerDoctrine.js";
import firstStrike from "./FirstStrikeDoctrine.js";
import space from "./SpaceDoctrine.js";

const DOCTRINES = [turtle, balanced, projection, steamroller, firstStrike, space];

export function selectDoctrines(frame, personality, posture) {
    let primary = balanced,
        best = -Infinity;
    for (const d of DOCTRINES) {
        const s = d.score(frame, personality, posture);
        if (s > best) {
            best = s;
            primary = d;
        }
    }
    const stack = [{doctrine: primary, weight: 1}];
    if (
        primary.id !== "firstStrike" &&
        frame.world.atWar &&
        (posture.mode === "press" || posture.mode === "blitz" || posture.mode === "decap")
    ) {
        stack.push({doctrine: firstStrike, weight: DOCTRINE.overlayWeight});
    }
    if (primary.id !== "space" && space.score(frame, personality, posture) > 0) {
        stack.push({doctrine: space, weight: DOCTRINE.overlayWeight});
    }
    return stack;
}

// Merges all doctrines' wants into one list, keeping the highest count per unit type so nothing is
// bought twice. Every doctrine also wants troops to take neighboring neutral land.
export function mergedWants(stack, frame, focus, personality) {
    const byKey = new Map();
    const merge = (item, weight) => {
        const key = `${item.kind}:${item.type}`;
        const urgency = item.urgency * weight;
        const cur = byKey.get(key);
        if (!cur) byKey.set(key, {...item, urgency});
        else {
            cur.target = Math.max(cur.target, item.target);
            cur.urgency = Math.max(cur.urgency, urgency);
            cur.reserve = Math.max(cur.reserve, item.reserve);
            if (item.minNet != null) cur.minNet = Math.max(cur.minNet ?? -Infinity, item.minNet);
        }
    };
    for (const {doctrine, weight} of stack) {
        for (const item of doctrine.wants(frame, focus, personality)) merge(item, weight);
    }
    const exp = wantList(frame);
    expansionWants(exp);
    for (const item of exp.items) merge(item, 1);
    return [...byKey.values()].sort((a, b) => b.urgency - a.urgency);
}

// The primary doctrine's patrol policy and scrap bias speak for the stack.
export const patrolPolicy = (stack, frame) => stack[0].doctrine.patrols(frame);
export const scrapBias = (stack) => stack[0].doctrine.scrapBias || {};
