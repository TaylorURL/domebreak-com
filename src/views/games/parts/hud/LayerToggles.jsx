import Icon from "../../../../components/icons/Icon.jsx";
import HUDTooltip from "./HUDTooltip.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// Every overlay the map can wear, in the order the column reads. The label is the
// tooltip; the glyph is the whole control.
const LAYERS = [
    {id: "countries", label: "Country Fill", icon: "map"},
    {id: "diplomacy", label: "Standings", icon: "diplomacy-scale"},
    {id: "states", label: "State Borders", icon: "border"},
    {id: "defense", label: "Defense Range", icon: "range"},
    {id: "radar", label: "Radar Coverage", icon: "radar"},
    {id: "pop", label: "Population Heat", icon: "heat"},
    {id: "backdrop", label: "World Cities", icon: "cities"},
];

const BTN =
    "grid place-items-center w-9 h-8 rounded-sm text-dim transition-[color,background-color] duration-[var(--dur-fast)] ease-out-db hover:text-text focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]";
const ON = "bg-accent-soft text-accent";

// The layer column, bottom right: what the map draws over the world, and whether it
// is drawn on a globe or flat.
export default function LayerToggles({layers, onToggle, globe, onGlobe}) {
    return (
        <div
            className="db-hud-panel relative flex flex-col items-center p-1 gap-0.5 pointer-events-auto"
            role="group"
            aria-label="Map layers"
        >
            {LAYERS.map((l) => (
                <HUDTooltip key={l.id} label={l.label} side="left">
                    <button
                        type="button"
                        className={cn(BTN, layers[l.id] && ON)}
                        aria-pressed={!!layers[l.id]}
                        aria-label={`${l.label} layer, ${layers[l.id] ? "on" : "off"}`}
                        onClick={() => onToggle(l.id)}
                    >
                        <Icon name={l.icon} size={18} />
                    </button>
                </HUDTooltip>
            ))}
            {onGlobe && (
                <>
                    <span className="h-px w-6 my-[3px] bg-line" aria-hidden="true" />
                    <HUDTooltip label="Globe View" side="left">
                        <button
                            type="button"
                            className={cn(BTN, globe && ON)}
                            aria-pressed={!!globe}
                            aria-label={globe ? "Globe view, on" : "Globe view, off"}
                            onClick={onGlobe}
                        >
                            <Icon name="globe" size={18} />
                        </button>
                    </HUDTooltip>
                </>
            )}
        </div>
    );
}
