import Icon from "../../../../components/icons/Icon.jsx";
import HUDTooltip from "./HUDTooltip.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// Every overlay the map can wear, in the order the row reads. `short` is the word under the glyph; the
// tooltip has the full name, and in a narrow window it is the only name.
const LAYERS = [
    {id: "countries", label: "Country Fill", short: "Nations", icon: "map"},
    {id: "diplomacy", label: "Standings", short: "Standing", icon: "diplomacy-scale"},
    {id: "states", label: "State Borders", short: "States", icon: "border"},
    {id: "defense", label: "Defense Range", short: "Defense", icon: "range"},
    {id: "radar", label: "Radar Coverage", short: "Radar", icon: "radar"},
    {id: "pop", label: "Population Heat", short: "People", icon: "heat"},
    {id: "backdrop", label: "World Cities", short: "Cities", icon: "cities"},
];

const BTN =
    "flex flex-col items-center justify-center gap-[4px] w-[58px] max-[1360px]:w-[52px] max-[1250px]:w-[30px] h-full border-l border-line font-cond text-[12px] font-medium leading-none transition-[color,background-color] duration-[var(--dur-fast)] ease-out-db hover:text-text focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]";
const look = (on) =>
    cn(BTN, on ? "bg-accent-soft text-text shadow-[inset_0_-2px_0_var(--accent)] [&>svg]:text-accent-hi" : "text-dim");

// What the map draws over the world, and whether it is drawn on a globe or flat.
export default function LayerToggles({layers, onToggle, globe, onGlobe}) {
    return (
        <div
            className="flex items-stretch h-[var(--top)] bg-panel border-b border-line pointer-events-auto"
            role="group"
            aria-label="Map layers"
        >
            {LAYERS.map((l) => (
                <HUDTooltip key={l.id} label={l.label} side="bottom">
                    <button
                        type="button"
                        className={look(layers[l.id])}
                        aria-pressed={!!layers[l.id]}
                        aria-label={`${l.label} layer, ${layers[l.id] ? "on" : "off"}`}
                        onClick={() => onToggle(l.id)}
                    >
                        <Icon name={l.icon} size={17} />
                        <span className="max-[1250px]:hidden">{l.short}</span>
                    </button>
                </HUDTooltip>
            ))}
            {onGlobe && (
                <HUDTooltip label="Globe View" side="bottom">
                    <button
                        type="button"
                        className={look(globe)}
                        aria-pressed={!!globe}
                        aria-label={globe ? "Globe view, on" : "Globe view, off"}
                        onClick={onGlobe}
                    >
                        <Icon name="globe" size={17} />
                        <span className="max-[1250px]:hidden">Globe</span>
                    </button>
                </HUDTooltip>
            )}
        </div>
    );
}
