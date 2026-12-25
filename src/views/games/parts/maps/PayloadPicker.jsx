import UnitIcon from "../../../../components/icons/UnitIcon.jsx";
import Icon from "../../../../components/icons/Icon.jsx";
import {allowedAmmo, FALLOUT, initialWarhead, WARHEADS} from "../../../../models/worlds/World.js";
import {WARHEAD_ICON} from "../../../../constants/games/GameConstants.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// Warhead picker for the player's own launch platforms, with each warhead's role and stock.
export default function PayloadPicker({unit, def, myNation, api}) {
    const loaded = unit.warhead || initialWarhead(unit.type);
    const lw = WARHEADS[loaded];
    const loadedFallout = FALLOUT.warheads.includes(loaded);
    const sig = def.signature; // the round this platform is built to deliver
    return (
        <div className="mt-3">
            <div className="flex items-baseline justify-between mb-1.5">
                <span className="text-[11px] font-medium text-faint">Payload</span>
                <span className="font-mono text-[10.5px] text-text">
                    {lw.name}
                    {sig === loaded && <span className="text-faint"> · signature</span>}
                </span>
            </div>
            <div className="flex gap-1.5">
                {allowedAmmo(unit.type).map((k) => {
                    const wh = WARHEADS[k];
                    const stock = myNation?.ammo?.[k] || 0;
                    const cur = loaded === k;
                    const empty = stock === 0;
                    const isSig = sig === k;
                    return (
                        <button
                            key={k}
                            className={cn(
                                "relative flex-1 min-w-0 flex flex-col items-center gap-[3px] py-2 px-1 border bg-transparent transition-[border-color,background,color] duration-[var(--dur-fast)] ease-out-db",
                                cur
                                    ? "border-accent bg-accent-soft text-text"
                                    : "border-line text-dim enabled:hover:border-line-2",
                                empty && !cur && "opacity-45",
                            )}
                            aria-pressed={cur}
                            aria-label={`${wh.name}: ${stock} in stock${isSig ? ", this platform's signature round" : ""}`}
                            title={`${wh.name}: ${wh.desc}${isSig ? " This platform's signature payload." : ""}${
                                FALLOUT.warheads.includes(k) ? " Leaves radioactive fallout." : ""
                            }`}
                            onClick={() => api.setWarhead(unit.id, k)}
                        >
                            {isSig && (
                                <Icon
                                    name="star"
                                    size={9}
                                    className="absolute top-[3px] right-[4px]"
                                    title="Signature payload"
                                />
                            )}
                            <UnitIcon name={WARHEAD_ICON[k]} size={20} />
                            <span className="font-mono text-[10.5px] font-semibold">{wh.short}</span>
                            <span className="text-[9.5px] text-faint">{wh.role}</span>
                            <span className={cn("font-mono tabular-nums text-[10px]", empty ? "text-red" : "text-dim")}>
                                {stock}
                            </span>
                        </button>
                    );
                })}
            </div>
            <p className="text-[10.5px] leading-[1.45] text-dim mt-1.5 mb-0">
                {lw.desc}
                {loadedFallout && <span className="text-red"> Leaves radioactive fallout.</span>}
            </p>
        </div>
    );
}
