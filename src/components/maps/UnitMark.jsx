import UnitIcon from "../icons/UnitIcon.jsx";
import {PLATE_PX, plateSprite, spriteURL} from "../../services/maps/EffectSpriteService.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";

// A unit's badge on the map. The shape says whose it is as well as the color: a square is the player's, a
// diamond is hostile, a circle is an ally. Aircraft and satellites are bare glyphs, since they move over
// other badges.
export default function UnitMark({name, side = "neutral", air = false, orbital = false, color, turn, style}) {
    const bare = air || orbital;
    return (
        <span className={cn("db-mark-unit", side, bare && "bare", orbital && "db-orbital")}>
            {!bare && (
                <img
                    className="absolute -inset-0.5 max-w-none pointer-events-none"
                    src={spriteURL(plateSprite(side))}
                    width={PLATE_PX}
                    height={PLATE_PX}
                    alt=""
                    draggable={false}
                />
            )}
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
