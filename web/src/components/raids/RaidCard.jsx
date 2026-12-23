import {Check} from "lucide-react";
import GameIcon from "../icons/GameIcon.jsx";
import {cn} from "../../utils/styles/ClassNameUtility.js";

// One battery in the visitor's hand. Choosing one that is already on the map picks it up.
export default function RaidCard({battery, selected, placed, disabled, onSelect}) {
    const reach = battery.minRange ? `${battery.minRange} to ${battery.range} km` : `${battery.range} km`;
    return (
        <button
            type="button"
            onClick={onSelect}
            disabled={disabled}
            aria-pressed={selected}
            className={cn("db-raid-card db-cut", selected && "is-selected", placed && "is-placed")}
        >
            <span className="db-raid-card-art">
                <GameIcon name={battery.icon} size={30} />
                {placed && (
                    <span className="db-raid-card-tick">
                        <Check size={11} strokeWidth={3.5} />
                    </span>
                )}
            </span>
            <span className="min-w-0">
                <span className="db-raid-card-name">
                    <span className="xl:hidden">{battery.short}</span>
                    <span className="hidden xl:inline">{battery.label}</span>
                </span>
                <span className="db-raid-card-stats">
                    <span>
                        <span className="xl:hidden">{battery.range} km</span>
                        <span className="hidden xl:inline">{reach}</span>
                    </span>
                    <span>{battery.odds}% hit</span>
                    {placed && !disabled && <span className="sr-only">On the map. Choose to move it.</span>}
                </span>
            </span>
            <kbd aria-hidden className="db-raid-card-key">
                {battery.hotkey}
            </kbd>
        </button>
    );
}
