// Whose thing it is, as the map draws it: units, city rings, capture bars and missiles. Plain hex because
// canvas and MapLibre paint can't read CSS variables.
export const TEAM_COLOR = {
    mine: "#3d76ff",
    war: "#e0574f",
    ally: "#9ecbff",
    peace: "#8f9bb0",
    neutral: "#5a6678",
    wiped: "#3a4454",
};

// What a token's mark is drawn in, chosen to stay readable on each team color.
export const TEAM_GLYPH = {
    [TEAM_COLOR.ally]: "#0b1a2e",
    [TEAM_COLOR.peace]: "#10151d",
};
export const GLYPH = "#ffffff";

// The nation relation the map asks about, as a team color.
export function teamInk(relation) {
    return relation === "war" ? TEAM_COLOR.war : relation === "ally" ? TEAM_COLOR.ally : TEAM_COLOR.peace;
}
