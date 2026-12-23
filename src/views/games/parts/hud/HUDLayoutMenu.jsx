import Icon from "../../../../components/icons/Icon.jsx";
import HUDTooltip from "./HUDTooltip.jsx";
import {HUD_PANELS} from "../../../../services/hud/HUDLayoutService.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {useDisclosure} from "../../../../hooks/disclosures/useDisclosure.js";

// Shows, hides and resets each panel, or resets the whole layout, even when every panel is hidden. `panels`
// lists only the panels on screen, such as no chat in solo play.
const ROW =
    "flex items-center justify-between gap-2 w-full px-2 py-[7px] border border-transparent text-left text-[12px] text-dim transition-[background,color,border-color] duration-[var(--dur-fast)] ease-out-db hover:bg-accent-soft hover:border-line-2 hover:text-text focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]";

export default function HUDLayoutMenu({layout, onToggle, onReset, onResetAll, panels = HUD_PANELS}) {
    const {open, toggle} = useDisclosure(false);
    const hiddenCount = panels.filter((p) => layout[p.id]?.hidden).length;

    return (
        <div className="relative w-full pointer-events-auto">
            {open && (
                <div
                    className="db-hud-panel db-hud-solid absolute bottom-0 right-full mr-3 w-[224px] motion-safe:animate-[dbPop_120ms_var(--ease-out)]"
                    role="menu"
                    aria-label="HUD layout"
                >
                    <header className="flex items-center px-3 h-[30px]">HUD Panels</header>
                    <div className="p-2">
                        {panels.map((p) => {
                            const hidden = !!layout[p.id]?.hidden;
                            return (
                                <div key={p.id} className="flex items-stretch">
                                    <button
                                        type="button"
                                        role="menuitemcheckbox"
                                        aria-checked={!hidden}
                                        className={cn(ROW, "flex-1 min-w-0")}
                                        onClick={() => onToggle(p.id, {hidden: !hidden})}
                                        title={hidden ? `Show ${p.label}` : `Hide ${p.label}`}
                                    >
                                        <span className={cn("truncate", hidden && "text-faint")}>{p.label}</span>
                                        <Icon
                                            name={hidden ? "eye-off" : "eye"}
                                            size={14}
                                            className={cn("flex-none", hidden ? "text-faint" : "text-accent")}
                                        />
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className={cn(ROW, "flex-none w-8 justify-center")}
                                        onClick={() => onReset(p.id)}
                                        title={`Reset ${p.label}`}
                                        aria-label={`Reset ${p.label}`}
                                    >
                                        <Icon name="reset" size={13} />
                                    </button>
                                </div>
                            );
                        })}
                        <button
                            type="button"
                            className={cn(ROW, "justify-start gap-2 mt-2 pt-[9px] border-t-hair")}
                            onClick={() => onResetAll()}
                            title="Reset every HUD panel to where it docks"
                        >
                            <Icon name="reset" size={13} className="flex-none" />
                            Reset Layout
                        </button>
                    </div>
                </div>
            )}
            {/* The tooltip stays shut while the menu is open, since both come from this
                button. */}
            <HUDTooltip label="Customize HUD Layout" side="left" disabled={open}>
                <button
                    type="button"
                    className={cn(
                        "relative grid place-items-center w-full h-9 text-dim transition-[color,background-color] duration-[var(--dur-fast)] ease-out-db hover:text-text hover:bg-raise focus-visible:outline-offset-[-3px]",
                        open && "bg-raise text-text",
                    )}
                    onClick={toggle}
                    aria-expanded={open}
                    aria-haspopup="menu"
                    aria-label="Customize HUD layout"
                >
                    <Icon name="sliders" size={16} />
                    {hiddenCount > 0 && !open && (
                        <span
                            className="absolute -top-px -right-px min-w-[14px] h-[14px] px-1 grid place-items-center bg-accent-fill text-accent-ink font-mono text-[12px] font-semibold leading-none tabular-nums"
                            aria-label={`${hiddenCount} hidden`}
                        >
                            {hiddenCount}
                        </span>
                    )}
                </button>
            </HUDTooltip>
        </div>
    );
}
