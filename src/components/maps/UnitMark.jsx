import UnitIcon from "../icons/UnitIcon.jsx";
import {cn} from "../../utils/styles/ClassNameUtility.js";

// A unit's badge on the map. The shape says whose it is as well as the color: a square is the player's, a
// diamond is hostile, a circle is an ally. Aircraft and satellites are bare glyphs, since they move over
// other badges.
export default function UnitMark({name, side = "neutral", air = false, orbital = false, color, turn, style}) {
    const bare = air || orbital;
    return (
        <span className={cn("db-mark-unit", side, bare && "bare", orbital && "db-orbital")}>
            {!bare && <i className="db-mark-plate" aria-hidden="true" />}
            <span
                className="relative inline-flex transition-transform duration-[170ms] ease-linear"
                style={
                    turn != null || style
                        ? {transform: turn != null ? `rotate(${turn}deg)` : undefined, ...style}
                        : undefined
                }
            >
                <UnitIcon name={name} size={bare ? 20 : 18} color={bare ? color : "currentColor"} />
            </span>
        </span>
    );
}
