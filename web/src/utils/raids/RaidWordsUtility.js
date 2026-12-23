// The raid in words: what to do now, what just happened, and how it ended.
import {CAPITAL_HITS, CITY_HITS, RAID_BATTERIES, RAID_CITIES} from "../../constants/raids/RaidConstants.js";

const labelOf = (type) => RAID_BATTERIES.find((b) => b.type === type)?.label;

const ORDINAL = ["", "first", "second", "third", "fourth"];

export const HIT_RULE = `A city falls on its ${ORDINAL[CITY_HITS]} hit, Washington on its ${ORDINAL[CAPITAL_HITS]}.`;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function raidInstruction({phase, demo, selected, note}) {
    if (demo) return "Demonstration. Tap the map to play it yourself.";
    if (note) return note;
    if (phase === "planning" && selected) {
        const {label, short, minRange} = RAID_BATTERIES.find((b) => b.type === selected);
        if (minRange) return `Place your ${short}. It can't hit inside its dashed ring.`;
        return `Tap the map to place your ${label}.`;
    }
    return "Raid inbound.";
}

export function raidVerdict({score, held}) {
    if (held) return "The Coast Held";
    return score.fallen.length === RAID_CITIES.length ? "The Coast Is Gone" : "The Coast Fell";
}

function list(names) {
    if (names.length < 2) return names.join("");
    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export const raidStopped = ({score}) => `${score.stopped} of ${score.total} missiles stopped.`;

export function raidLosses({score, cities}) {
    const hurt = cities.filter((c) => c.share < 1 && c.share > 0).map((c) => c.label);
    const lost = score.fallen.length ? `You lost ${list(score.fallen)}.` : "No city fell.";
    const damaged = hurt.length
        ? ` ${list(hurt)} ${hurt.length === 1 ? "was hit and still stands" : "were hit and still stand"}.`
        : "";
    return `${lost}${damaged}`;
}

// What would have helped, read from how the missiles that got through did it.
export function raidAdvice({score, held}) {
    if (held) return null;
    if (!score.unshot && !score.single) return "Your batteries fired and missed. The same plan can hold next time.";
    if (score.unshot >= score.single)
        return `${plural(score.unshot, "missile", "missiles")} got through without a shot fired. Cover more of the coast.`;
    return `${plural(score.single, "missile", "missiles")} got past one battery with no second behind it. Overlap the domes.`;
}

// Read out by screen readers each time it changes.
export function raidAnnouncement(state) {
    const {phase, demo, selected, note, batteries, cities, score} = state;
    if (demo) return "";
    if (phase === "done")
        return [`${raidVerdict(state)}.`, raidStopped(state), raidLosses(state), raidAdvice(state), HIT_RULE]
            .filter(Boolean)
            .join(" ");
    if (phase === "flying") {
        const left = score.total - score.stopped - score.hit;
        const hurt = cities.filter((c) => c.share < 1).map((c) => `${c.label} ${c.share > 0 ? "damaged" : "fallen"}`);
        return `${score.stopped} stopped, ${score.hit} hit, ${left} still coming. ${hurt.join(", ")}`;
    }
    if (note) return note;
    const newest = batteries[batteries.length - 1];
    if (!newest) return "";
    const placed = `${labelOf(newest.type)} placed near ${newest.near}.`;
    return selected ? `${placed} Next, your ${labelOf(selected)}.` : `${placed} Raid inbound.`;
}
