import Flag from "../../../../components/icons/Flag.jsx";
import {TEAM_COLOR} from "../../../../constants/maps/TeamColorConstants.js";
import HUDTooltip from "./HUDTooltip.jsx";

const ORDER = {war: 0, ally: 1, peace: 2};
const STANCE = {war: "At War", ally: "Allied", peace: "At Peace"};

// The other powers in the war as flags, each over a bar in the color of its stance. Enemies come first, then
// allies. A flag opens that country; the count at the end opens the full list.
export default function NationFlags({world, myNation, max, onOpenCountry, onOpenAll}) {
    const stanceOf = (n) => {
        const r = myNation?.relations?.[n.slot];
        return r === "war" || r === "ally" ? r : "peace";
    };
    const others = world.nations
        .filter((n) => n.slot !== myNation?.slot && n.alive && n.active !== false)
        .map((n) => ({n, stance: stanceOf(n)}))
        .sort((a, b) => ORDER[a.stance] - ORDER[b.stance]);
    if (!others.length) return null;
    const rest = others.length - max;
    return (
        <div className="flex items-stretch px-[6px]" role="group" aria-label="Other powers">
            {others.slice(0, max).map(({n, stance}) => (
                <HUDTooltip key={n.slot} label={n.name} detail={STANCE[stance]} side="bottom">
                    <button
                        type="button"
                        className="flex flex-col items-center justify-center gap-[5px] w-[42px] transition-colors duration-[var(--dur-fast)] hover:bg-raise focus-visible:outline-offset-[-3px] [-webkit-app-region:no-drag]"
                        onClick={() => onOpenCountry(n.slot)}
                        aria-label={`${n.name}, ${STANCE[stance].toLowerCase()}`}
                    >
                        <Flag iso={n.iso} className="w-[30px] h-[20px] rounded-[2px]" />
                        <i className="w-[30px] h-[4px] rounded-[1px]" style={{background: TEAM_COLOR[stance]}} />
                    </button>
                </HUDTooltip>
            ))}
            {rest > 0 && (
                <button
                    type="button"
                    className="min-w-[38px] px-1 font-mono text-[14px] font-semibold text-dim hover:text-text focus-visible:outline-offset-[-3px] [-webkit-app-region:no-drag]"
                    onClick={onOpenAll}
                    aria-label={`${rest} more powers`}
                >
                    +{rest}
                </button>
            )}
        </div>
    );
}
