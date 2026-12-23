import UnitIcon from "./UnitIcon.jsx";
import {GLYPH, TEAM_GLYPH} from "../../constants/maps/TeamColorConstants.js";
import {VIT_GREEN, VIT_RED, VIT_WHITE} from "../../utils/vitality/VitalityUtility.js";

// Degrees the health arc sweeps when full, with the gap at the bottom.
const ARC = 280;
const ARC_FROM = 180 + (360 - ARC) / 2;

// Full health keeps the arc in the owner's color, so a colored arc always means damage.
function arcColor(health, color) {
    if (health > 0.995) return color;
    return health > 0.66 ? VIT_GREEN : health > 0.33 ? VIT_WHITE : VIT_RED;
}

// A unit on the map: a thick plate in its owner's color with the unit's mark on it, inside an arc that
// empties as it takes damage. `rotate` turns only the mark.
export default function UnitToken({name, color, size = 34, health = 1, rotate = null}) {
    const deg = Math.round(ARC * Math.max(0.02, Math.min(1, health)));
    return (
        <span
            className="db-token"
            style={{
                "--team": color,
                width: size,
                height: size,
                background: `conic-gradient(from ${ARC_FROM}deg, ${arcColor(health, color)} ${deg}deg, #0a0e15 ${deg}deg ${ARC}deg, transparent ${ARC}deg)`,
            }}
        >
            <span className="db-token-plate">
                <span
                    className="db-token-mark"
                    style={rotate == null ? undefined : {transform: `rotate(${rotate}deg)`}}
                >
                    <UnitIcon name={name} color={TEAM_GLYPH[color] || GLYPH} size={Math.round(size * 0.56)} />
                </span>
            </span>
        </span>
    );
}
