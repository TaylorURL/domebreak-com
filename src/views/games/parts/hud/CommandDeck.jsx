import {useEffect, useState} from "react";
import {UNIT_ICON, unitLabel, unitLockReason, UNITS, WARHEAD_ORDER, WARHEADS} from "../../../../models/worlds/World.js";
import {WARHEAD_ICON} from "../../../../constants/games/GameConstants.js";
import {DECK_TABS, deckTabOf} from "../../../../constants/hotbar/DeckConstants.js";
import {hotbarKeyOf} from "../../../../constants/hotbar/HotbarConstants.js";
import BuildCard from "../../../../components/cards/BuildCard.jsx";
import UnitIcon from "../../../../components/icons/UnitIcon.jsx";
import HUDTooltip from "./HUDTooltip.jsx";
import {prodEta, prodLabel} from "../../../../utils/production/ProductionLabelUtility.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {unitPhrase} from "../../../../utils/news/NewsHeadlineUtility.js";

// A card is too narrow for "(SSN)" and the like; its tooltip and label keep the full name.
const cardName = (label) => label.replace(/ \(.+\)$/, "");

function Round({type, count}) {
    const wh = WARHEADS[type];
    return (
        <HUDTooltip label={wh.name} detail={`${count} in the stockpile`}>
            <div
                className={cn(
                    "flex items-center gap-[5px] px-[7px] max-[1199px]:px-[5px]",
                    count > 0 ? "text-text" : "text-faint",
                )}
                role="img"
                aria-label={`${wh.name}: ${count} held`}
            >
                <UnitIcon name={WARHEAD_ICON[type]} size={17} color={count > 0 ? "var(--cyan)" : "currentColor"} />
                <b className="font-mono text-[14px] font-semibold leading-none">{count}</b>
            </div>
        </HUDTooltip>
    );
}

// Clears the tab plate, so a card's tooltip never covers it.
const TIP_GAP = 56;

// Everything the player can build, dealt as a hand of cards along the bottom, one tab at a time. Keys 1 to 8
// work from any tab, and the tab follows whatever they arm.
export default function CommandDeck({world, mySlot, myNation, placing, onPlace}) {
    const [tab, setTab] = useState(DECK_TABS[0].id);
    useEffect(() => {
        const to = placing && deckTabOf(placing);
        if (to) setTab(to);
    }, [placing]);

    const ammo = myNation?.ammo || {};
    const points = myNation?.points ?? 0;
    const cur = myNation?.prod?.current || null;
    const queue = myNation?.prod?.queue || [];
    const {types} = DECK_TABS.find((t) => t.id === tab);

    return (
        <div className="flex flex-col items-center gap-2 w-full" role="group" aria-label="Command deck">
            <div className="db-hud-panel flex items-stretch h-[38px] max-w-full pointer-events-auto">
                <div className="flex pl-1" role="tablist" aria-label="Build cards">
                    {DECK_TABS.map((t) => (
                        <button
                            type="button"
                            key={t.id}
                            role="tab"
                            aria-selected={tab === t.id}
                            className={cn(
                                "relative px-3 max-[1199px]:px-[8px] font-display text-[14px] font-semibold transition-colors duration-[var(--dur-fast)] focus-visible:outline-offset-[-3px]",
                                tab === t.id
                                    ? "text-text shadow-[inset_0_-3px_0_var(--accent)]"
                                    : "text-dim hover:text-text",
                            )}
                            onClick={() => setTab(t.id)}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
                <div
                    className="flex items-stretch px-1 ml-1 border-l border-line"
                    role="group"
                    aria-label="Warhead stockpile"
                >
                    {WARHEAD_ORDER.map((t) => (
                        <Round key={t} type={t} count={ammo[t] ?? 0} />
                    ))}
                </div>
                <div
                    className="flex items-center gap-2 pl-3 pr-5 w-[208px] min-w-0 overflow-hidden border-l border-line text-[13px] whitespace-nowrap"
                    aria-live="polite"
                >
                    <span className={cn("truncate font-semibold", cur ? "text-text" : "text-faint")}>
                        {cur ? prodLabel(cur.item, myNation?.iso) : "Nothing building"}
                    </span>
                    {cur && <span className="font-mono text-dim">{prodEta(cur)}s</span>}
                    {queue.length > 0 && <span className="ml-auto text-dim">+{queue.length}</span>}
                </div>
            </div>
            <div
                className="db-hand flex justify-center gap-[6px] w-full max-w-[1240px]"
                role="group"
                aria-label="Build hotbar"
            >
                {types.map((type) => {
                    const lock = unitLockReason(world, mySlot, type);
                    const label = unitLabel(type, myNation?.iso);
                    const key = hotbarKeyOf(type);
                    const building = cur?.item.kind === "unit" && cur.item.type === type;
                    const queued = queue.filter((it) => it.kind === "unit" && it.type === type).length;
                    return (
                        <HUDTooltip key={type} label={label} hint={key} detail={lock || UNITS[type].desc} gap={TIP_GAP}>
                            <BuildCard
                                className="pointer-events-auto"
                                icon={UNIT_ICON[type]}
                                name={cardName(label)}
                                cost={UNITS[type].cost}
                                hotkey={key}
                                locked={!!lock}
                                armed={placing === type}
                                afford={points >= UNITS[type].cost}
                                queued={queued + (building ? 1 : 0)}
                                progress={building ? cur.progress || 0 : null}
                                onClick={() => onPlace?.(type)}
                                aria-pressed={placing === type}
                                aria-label={
                                    lock
                                        ? `${label}, locked: ${lock}`
                                        : `Place ${unitPhrase(label)}${key ? `, key ${key}` : ""}`
                                }
                            />
                        </HUDTooltip>
                    );
                })}
            </div>
        </div>
    );
}
