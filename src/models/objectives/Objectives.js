// The player's goals and whether each is met. GoalsPanel.jsx only shows what this returns,
// and the numbers live in OBJECTIVES_TUNING. Never changes the world.
import {OBJECTIVES_TUNING, UNITS} from "../../constants/games/GameConstants.js";
import {radarLandCoverage} from "../worlds/WorldQueries.js";

// In the order the player should do them. A task is either "build N of a type" or
// "get this share of land under radar".
export const OBJECTIVES = [
    {
        id: "command-and-air",
        title: "Establish Command",
        blurb: "Stand up national command authority and forward air power.",
        tasks: [
            {id: "bunker", kind: "build", type: "bunker", need: OBJECTIVES_TUNING.bunkersRequired},
            {id: "airstrips", kind: "build", type: "airstrip", need: OBJECTIVES_TUNING.airstripsRequired},
        ],
    },
    {
        id: "early-warning",
        title: "Early Warning Net",
        blurb: "Blanket your own territory in radar coverage.",
        tasks: [{id: "radar-cover", kind: "coverage", need: OBJECTIVES_TUNING.radarLandCover}],
    },
    {
        id: "industrial-base",
        title: "Industrial Base",
        blurb: "Grow the war economy that pays for everything else.",
        tasks: [
            {id: "factories", kind: "build", type: "factory", need: OBJECTIVES_TUNING.factoriesRequired},
            {id: "refineries", kind: "build", type: "refinery", need: OBJECTIVES_TUNING.refineriesRequired},
        ],
    },
    {
        id: "point-defense",
        title: "Point Defense",
        blurb: "Ring your cities with layered surface-to-air fire.",
        tasks: [
            {id: "sam-batteries", kind: "build", type: "battery", need: OBJECTIVES_TUNING.samBatteriesRequired},
            {id: "patriots", kind: "build", type: "patriot", need: OBJECTIVES_TUNING.patriotsRequired},
        ],
    },
    {
        id: "missile-shield",
        title: "Missile Shield",
        blurb: "Stand up mid-course and terminal ballistic-missile defense.",
        tasks: [
            {id: "thaad", kind: "build", type: "thaad", need: OBJECTIVES_TUNING.thaadRequired},
            {id: "aegis", kind: "build", type: "aegis", need: OBJECTIVES_TUNING.aegisRequired},
        ],
    },
    {
        id: "strike-force",
        title: "Strike Force",
        blurb: "Field the offensive missiles to threaten a first strike.",
        tasks: [
            {id: "silos", kind: "build", type: "silo", need: OBJECTIVES_TUNING.silosRequired},
            {id: "launchers", kind: "build", type: "launcher", need: OBJECTIVES_TUNING.launchersRequired},
        ],
    },
];

// Live count of a nation's standing (hp > 0) structures of a given unit type.
function builtCount(w, slot, type) {
    let n = 0;
    for (const u of w.units) if (u.slot === slot && u.type === type && u.hp > 0) n++;
    return n;
}

// The "2 / 3" text stops at the target, so building extra still reads as done.
// `coverage` is passed in so the slow land scan runs once, not once per task.
function evalTask(task, w, slot, coverage) {
    if (task.kind === "coverage") {
        const have = coverage;
        return {
            id: task.id,
            label: `Radar coverage of your land`,
            kind: "coverage",
            done: have >= task.need,
            progress: task.need > 0 ? Math.min(1, have / task.need) : 1,
            detail: `${Math.round(have * 100)}% / ${Math.round(task.need * 100)}%`,
        };
    }
    // kind: "build" — count standing structures of the task's unit type.
    const have = builtCount(w, slot, task.type);
    const label = UNITS[task.type]?.label || task.type;
    return {
        id: task.id,
        label: task.need > 1 ? `${label} ×${task.need}` : label,
        kind: "build",
        done: have >= task.need,
        progress: task.need > 0 ? Math.min(1, have / task.need) : 1,
        detail: `${Math.min(have, task.need)} / ${task.need}`,
    };
}

// Still slow enough that callers should cache it, say once per game-second,
// rather than run it every frame.
export function evaluateObjectives(w, slot) {
    if (!w || slot == null) return [];
    const needsCoverage = OBJECTIVES.some((o) => o.tasks.some((t) => t.kind === "coverage"));
    const coverage = needsCoverage ? radarLandCoverage(w, slot) : 0;
    return OBJECTIVES.map((o) => {
        const tasks = o.tasks.map((t) => evalTask(t, w, slot, coverage));
        return {
            id: o.id,
            title: o.title,
            blurb: o.blurb,
            done: tasks.every((t) => t.done),
            tasks,
        };
    });
}
