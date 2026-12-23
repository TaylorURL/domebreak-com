import {colorForSlot} from "../../../../constants/games/GameConstants.js";
import HUDTooltip from "./HUDTooltip.jsx";

// The player's saved map points. A name that gets cut off shows in full in a tooltip at
// the side, over the map instead of the next pin.
export default function PinnedBar({pins, onGo, onRemove}) {
    if (!pins.length) return null;
    return (
        <div className="flex-none max-h-[168px] overflow-y-auto db-scroll bg-panel border-t border-line pointer-events-auto">
            <h3 className="m-0 px-3 pt-3 pb-1 font-cond text-[14px] font-semibold leading-none">Pinned</h3>
            <div className="px-[7px] pb-[6px]">
                {pins.map((p) => (
                    <div key={p.key} className="flex items-center gap-1">
                        <HUDTooltip label={p.label} side="right" truncatedOnly>
                            <button
                                className="flex-1 flex items-center gap-[7px] bg-transparent border border-transparent text-text text-left text-xs px-[5px] py-1 whitespace-nowrap overflow-hidden text-ellipsis transition-[background,color,border-color] duration-[var(--dur-fast)] ease-out-db hover:bg-accent-soft hover:border-line-2 focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]"
                                onClick={() => onGo(p)}
                                aria-label={`Fly to ${p.label}`}
                            >
                                <span
                                    className="db-led"
                                    style={{color: p.color || colorForSlot(0)}}
                                    aria-hidden="true"
                                />
                                {p.label}
                            </button>
                        </HUDTooltip>
                        <button
                            className="bg-transparent border-none text-faint text-sm px-1 py-0 transition-colors duration-[var(--dur-fast)] hover:text-danger"
                            onClick={() => onRemove(p.key)}
                            aria-label={`Remove pin ${p.label}`}
                        >
                            ×
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );
}
