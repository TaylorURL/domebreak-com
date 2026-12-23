// Canvas can't read CSS variables cheaply on every frame, so the map's colors live here. They are the
// game's own map colors: own land blue, everyone else in the dark land tones.
import {BORDER_INK, GRATICULE_LINE, LAND_TONES, SEA, SEA_DEPTHS} from "@game/constants/maps/MapPaintConstants.js";
import {GLYPH, TEAM_COLOR} from "@game/constants/maps/TeamColorConstants.js";
import {LINE, SOLID} from "@game/utils/maps/PoliticalTintUtility.js";

export const GLOBE_COLORS = {
    space: "#000000",
    seaNear: SEA,
    seaFar: SEA_DEPTHS[0],
    shelf: SEA_DEPTHS[0],
    rim: TEAM_COLOR.mine,
    graticule: GRATICULE_LINE,
    border: BORDER_INK,
    own: {fill: SOLID.mine, edge: LINE.mine},
    others: LAND_TONES,
    otherEdge: LINE.neutral,
    mine: TEAM_COLOR.mine,
    hostile: TEAM_COLOR.war,
    hostileHot: "#ffe3e0",
    friendly: "#9ecbff",
    ink: GLYPH,
    plate: "#0a0e15",
};
