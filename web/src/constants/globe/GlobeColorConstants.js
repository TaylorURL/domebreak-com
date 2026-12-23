// Canvas can't read CSS variables cheaply on every frame, so the map's colors live here.
// Land is toned by relation: own blue, everyone else grey.
export const GLOBE_COLORS = {
    space: "#000000",
    seaNear: "#04070d",
    seaFar: "#0a1424",
    rim: "#3d76ff",
    graticule: "rgba(158, 203, 255, 0.07)",
    own: {fill: "#17336b", band: "#1f4693", edge: "#79aefc", side: "#0b1c40"},
    other: {fill: "#171c25", band: "#1f2631", edge: "#465264", side: "#0b0e13"},
    hostile: "#e0574f",
    hostileCore: "#ffd9d6",
    friendly: "#9ecbff",
    friendlyCore: "#ffffff",
    token: "#2b64f0",
    tokenSide: "#163a93",
    ink: "#f4f4f4",
    good: "#5fe39a",
};
