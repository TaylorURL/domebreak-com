import Icon from "../icons/Icon.jsx";
import UnitIcon from "../icons/UnitIcon.jsx";
import Points from "../stats/Points.jsx";
import {cn} from "../../utils/styles/ClassNameUtility.js";

// A picture card for one thing the player can build, used by the command deck and the Build drawer. Takes any
// button prop too, so it can sit inside a HUDTooltip. `foot` is the line beside the cost.
export default function BuildCard({
    icon,
    name,
    cost,
    hotkey,
    locked,
    armed,
    afford = true,
    queued = 0,
    progress = null,
    foot,
    className,
    ...rest
}) {
    return (
        <button
            type="button"
            className={cn("db-build", armed && "armed", locked && "locked", !locked && !afford && "short", className)}
            {...rest}
        >
            <span className="db-build-art" aria-hidden="true">
                <UnitIcon name={icon} size={44} />
                {hotkey && <kbd className="db-kbd absolute left-[6px] top-[6px]">{hotkey}</kbd>}
                {queued > 0 && <span className="db-build-count">×{queued}</span>}
                {locked && <Icon name="lock" size={15} className="absolute right-[7px] bottom-[6px]" />}
            </span>
            <span className="db-build-name">{name}</span>
            <span className="db-build-cost">
                <Points value={cost} size={12} />
                {foot && <span className="text-dim">{foot}</span>}
            </span>
            {progress !== null && (
                <span className="db-build-bar" aria-hidden="true">
                    <i style={{width: `${Math.round(progress * 100)}%`}} />
                </span>
            )}
        </button>
    );
}
