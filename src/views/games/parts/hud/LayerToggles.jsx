import Icon from "../../../../components/icons/Icon.jsx";
import HUDTooltip from "./HUDTooltip.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// Every overlay the map can wear, in the order the arc reads.
const LAYERS = [
    {id: "countries", label: "Country Fill", icon: "map"},
    {id: "diplomacy", label: "Standings", icon: "diplomacy-scale"},
    {id: "states", label: "State Borders", icon: "border"},
    {id: "defense", label: "Defense Range", icon: "range"},
    {id: "radar", label: "Radar Coverage", icon: "radar"},
    {id: "pop", label: "Population Heat", icon: "heat"},
    {id: "backdrop", label: "World Cities", icon: "cities"},
];

const BLOCK = 226; // the square the globe and its buttons fill, in px
const GLOBE_R = 84;
const GLOBE_INSET = 4; // the globe's ring, so it isn't cut at the corner
const ARC_R = 110;
const BTN_PX = 32;
const FROM_DEG = -97;
const STEP_DEG = 17.6;

const BTN =
    "absolute grid place-items-center w-8 h-8 rounded-full border transition-[color,background-color,border-color] duration-[var(--dur-fast)] ease-out-db pointer-events-auto";
const OFF = "bg-panel border-line-2 text-dim hover:text-text hover:border-accent-hi";
const ON = "bg-accent-fill border-accent-fill text-accent-ink hover:bg-accent-fill-hi";

const place = (i) => {
    const a = ((FROM_DEG + i * STEP_DEG) * Math.PI) / 180;
    return {
        left: GLOBE_INSET + GLOBE_R + Math.cos(a) * ARC_R - BTN_PX / 2,
        top: BLOCK - GLOBE_INSET - GLOBE_R + Math.sin(a) * ARC_R - BTN_PX / 2,
    };
};

// What the map draws over the world and whether it is a globe or flat, in an arc around the minimap that
// comes in as `children`.
export default function LayerToggles({layers, onToggle, globe, onGlobe, children}) {
    const items = LAYERS.map((l) => ({
        ...l,
        on: !!layers[l.id],
        aria: `${l.label} layer, ${layers[l.id] ? "on" : "off"}`,
        act: () => onToggle(l.id),
    }));
    if (onGlobe)
        items.push({
            id: "globe",
            label: "Globe View",
            icon: "globe",
            on: !!globe,
            aria: globe ? "Globe view, on" : "Globe view, off",
            act: onGlobe,
        });
    return (
        <div className="relative" style={{width: BLOCK, height: BLOCK}} role="group" aria-label="Map layers">
            <div className="absolute" style={{left: GLOBE_INSET, bottom: GLOBE_INSET}}>
                {children}
            </div>
            {items.map((l, i) => (
                <HUDTooltip key={l.id} label={l.label}>
                    <button
                        type="button"
                        className={cn(BTN, l.on ? ON : OFF)}
                        style={place(i)}
                        aria-pressed={l.on}
                        aria-label={l.aria}
                        onClick={l.act}
                    >
                        <Icon name={l.icon} size={17} />
                    </button>
                </HUDTooltip>
            ))}
        </div>
    );
}
