import {UNIT_ICON, unitLabel, unitLockReason, WARHEAD_ORDER, WARHEADS} from "../../../../models/worlds/World.js";
import {WARHEAD_ICON} from "../../../../constants/games/GameConstants.js";
import UnitIcon from "../../../../components/icons/UnitIcon.jsx";
import HUDTooltip from "./HUDTooltip.jsx";
import {prodLabel, prodTime} from "../../../../utils/production/ProductionLabelUtility.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {HOTBAR} from "../../../../constants/hotbar/HotbarConstants.js";
import {unitPhrase} from "../../../../utils/news/NewsHeadlineUtility.js";

// The cell's word for each warhead, short enough to sit under its count.
const STOCK_WORD = {
    standard: "Conv.",
    cluster: "Cluster",
    hgv: "Hyper",
    thermo: "Thermo",
    thermomirv: "MIRV",
    sicbm: "SICBM",
};

// One warhead's stock. The tooltip has the full name.
function Round({type, count}) {
    const wh = WARHEADS[type];
    return (
        <HUDTooltip label={wh.name} detail={`${count} in the stockpile`}>
            <div
                className="flex-1 min-w-0 flex flex-col items-center justify-center gap-[4px] border-r border-line last:border-r-0"
                role="img"
                aria-label={`${wh.name}: ${count} held`}
            >
                <span className={cn("flex items-center gap-[5px]", count > 0 ? "text-text" : "text-faint")}>
                    <UnitIcon name={WARHEAD_ICON[type]} size={15} />
                    <b className="font-mono text-[14px] font-semibold tabular-nums leading-none">{count}</b>
                </span>
                <small className="font-cond text-[12px] font-medium leading-none text-faint">
                    {STOCK_WORD[type] || wh.short}
                </small>
            </div>
        </HUDTooltip>
    );
}

// The bottom row: the stockpile, the build hotbar and what the line is turning out. A hotbar slot's tooltip
// gives the full name and, if locked, what it needs.
export default function CommandDeck({world, mySlot, myNation, placing, onPlace}) {
    const ammo = myNation?.ammo || {};
    const cur = myNation?.prod?.current || null;
    const queue = myNation?.prod?.queue || [];
    const eta = cur ? Math.max(0, Math.ceil(prodTime(cur.item) * (1 - cur.progress))) : 0;

    return (
        <div
            className="flex items-stretch h-[var(--deck)] bg-panel border-t border-line pointer-events-auto"
            role="group"
            aria-label="Command deck"
        >
            <div
                className="flex-none flex items-stretch w-[var(--col)] border-r border-line"
                role="group"
                aria-label="Warhead stockpile"
            >
                {WARHEAD_ORDER.map((t) => (
                    <Round key={t} type={t} count={ammo[t] ?? 0} />
                ))}
            </div>

            <div className="flex-1 min-w-0 flex items-stretch" role="group" aria-label="Build hotbar">
                {HOTBAR.map((s, i) => {
                    const lock = unitLockReason(world, mySlot, s.type);
                    const on = placing === s.type;
                    const building = cur?.item.kind === "unit" && cur.item.type === s.type;
                    const label = unitLabel(s.type);
                    return (
                        <HUDTooltip key={s.type} label={label} hint={i + 1} detail={lock}>
                            <button
                                type="button"
                                className={cn(
                                    "relative flex-1 min-w-0 flex items-center justify-center gap-[7px] px-2 max-[1360px]:gap-[5px] max-[1360px]:px-1 max-[1360px]:text-[13px] border-r border-line font-cond text-[14px] font-semibold leading-none transition-[color,background-color] duration-[var(--dur-fast)] ease-out-db focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]",
                                    on
                                        ? "bg-accent-fill text-accent-ink"
                                        : lock
                                          ? "text-faint hover:text-dim"
                                          : "text-text hover:bg-bg-2",
                                )}
                                onClick={() => onPlace?.(s.type)}
                                aria-pressed={on}
                                aria-label={
                                    lock ? `${label}, locked: ${lock}` : `Place ${unitPhrase(label)}, key ${i + 1}`
                                }
                            >
                                <span
                                    className={cn(
                                        "font-mono text-[12px] font-medium",
                                        on ? "text-accent-ink" : "text-faint",
                                    )}
                                    aria-hidden="true"
                                >
                                    {i + 1}
                                </span>
                                <UnitIcon name={UNIT_ICON[s.type]} size={20} className={lock ? "opacity-45" : ""} />
                                <span className="truncate leading-[20px] max-[1250px]:hidden">{s.short}</span>
                                {building && (
                                    <i className="absolute inset-x-0 bottom-0 h-[2px] bg-line" aria-hidden="true">
                                        <i
                                            className="block h-full bg-accent"
                                            style={{width: `${Math.round((cur.progress || 0) * 100)}%`}}
                                        />
                                    </i>
                                )}
                            </button>
                        </HUDTooltip>
                    );
                })}
            </div>

            <div
                className="flex-none flex flex-col justify-center gap-px w-[176px] max-[1360px]:w-[132px] px-3 text-[12px] leading-[16px]"
                aria-live="polite"
            >
                <b className="truncate font-cond text-[14px] font-semibold leading-[18px] text-text">
                    {cur ? prodLabel(cur.item, myNation?.iso) : "Line Idle"}
                </b>
                <span className="truncate text-dim">
                    {cur && `${eta}s · `}
                    {queue.length ? `${queue.length} queued` : "Nothing queued"}
                </span>
            </div>
        </div>
    );
}
