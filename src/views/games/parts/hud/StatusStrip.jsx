// The clock, the game speed and, online, the player's own badge.
import {GAME_SPEEDS} from "../../../../constants/games/GameConstants.js";
import {keyLabel, resolveKeys} from "../../../../utils/keybindings/KeybindingUtility.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import Icon from "../../../../components/icons/Icon.jsx";
import HUDTooltip from "./HUDTooltip.jsx";
import {segment, segmentItem} from "../../../../constants/styles/VariantConstants.js";
import {gameDate} from "../../../../utils/formatting/GameClockUtility.js";

// The speed segment's label: the multiplier as the rules define it.
const speedLabel = (s) => `${s}×`;

export default function StatusStrip({world, api, keys, online, meBadge}) {
    const K = resolveKeys(keys);
    const {date, time} = gameDate(world.time);

    return (
        <div
            className="flex items-center gap-4 max-[1360px]:gap-3 h-[var(--top)] px-4 max-[1360px]:px-3 bg-panel border-b border-line pointer-events-auto [-webkit-app-region:drag]"
            aria-label="Clock and speed"
        >
            {/* Fixed to the widest date, so the speed control beside it never shifts. */}
            <span className="min-w-[7ch] font-mono tabular-nums whitespace-nowrap leading-none">
                <b className="block text-[17px] font-semibold text-text">{time}</b>
                <span className="block mt-[4px] text-[12px] text-dim">{date.split(",")[0]}</span>
            </span>
            {online ? (
                <span className="flex items-center gap-[7px] whitespace-nowrap" aria-live="polite">
                    <span className="db-led db-led-ok" aria-hidden="true" />
                    <span className="font-mono text-[12px] font-semibold tabular-nums text-dim">
                        {world.startsIn > 0 ? `Battle begins in ${world.startsIn}s` : "Live · 1×"}
                    </span>
                </span>
            ) : (
                <span className={cn(segment(), "[-webkit-app-region:no-drag]")} role="group" aria-label="Game speed">
                    <HUDTooltip label="Pause" hint={keyLabel(K.pause)} side="bottom">
                        <button
                            type="button"
                            className={cn(segmentItem({on: world.paused}), "min-w-[36px]")}
                            onClick={world.paused ? api.play : api.pause}
                            aria-pressed={world.paused}
                            aria-label="Pause"
                        >
                            <Icon name="pause" size={13} />
                        </button>
                    </HUDTooltip>
                    {GAME_SPEEDS.map((s) => (
                        <button
                            type="button"
                            key={s}
                            className={cn(
                                segmentItem({on: !world.paused && world.speed === s}),
                                "min-w-[36px] tabular-nums",
                            )}
                            aria-pressed={!world.paused && world.speed === s}
                            onClick={() => api.setSpeed(s)}
                        >
                            {speedLabel(s)}
                        </button>
                    ))}
                </span>
            )}
            {online && meBadge && <div className="[-webkit-app-region:no-drag]">{meBadge}</div>}
        </div>
    );
}
