import Icon from "../../../../components/icons/Icon.jsx";
import {keyLabel, resolveKeys} from "../../../../utils/keybindings/KeybindingUtility.js";
import {holdHUDBox} from "../../../../services/hud/HUDBoxService.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// `id` names both the screen and its key action in KEY_ACTIONS, so the letter shown and the hotkey
// always match.
const DOCK_ITEMS = [
    {id: "production", label: "Build", icon: "factory"},
    {id: "battle", label: "Plan", icon: "target"},
    {id: "diplomacy", label: "Talks", icon: "flag"},
    {id: "nation", label: "Nation", icon: "city"},
    {id: "goals", label: "Goals", icon: "shield"},
    {id: "log", label: "Log", icon: "book"},
];

const ITEM =
    "relative flex-1 min-w-0 h-full flex items-center justify-center gap-2 text-[13px] font-medium text-dim rounded-sm transition-[color,background-color] duration-[var(--dur-fast)] ease-out-db hover:text-text hover:bg-hair focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]";

// The command bar, bottom center. Each tab opens its screen in the sheet above and closes it again.
export default function Dock({panel, keys, onPanel, onPause}) {
    const K = resolveKeys(keys);
    return (
        <nav
            ref={holdHUDBox}
            className="db-hud-panel relative flex items-stretch w-full h-[46px] p-1 gap-[2px] pointer-events-auto"
            aria-label="Command"
        >
            {DOCK_ITEMS.map((it) => {
                const on = panel === it.id;
                return (
                    <button
                        type="button"
                        key={it.id}
                        className={cn(ITEM, on && "bg-accent-soft text-text shadow-[inset_0_-2px_0_var(--accent)]")}
                        onClick={() => onPanel?.(it.id)}
                        aria-pressed={on}
                    >
                        <Icon name={it.icon} size={17} className={cn(on && "text-accent")} />
                        {it.label}
                        {K[it.id] && (
                            <span className="text-[12px] text-faint" aria-hidden="true">
                                {keyLabel(K[it.id])}
                            </span>
                        )}
                    </button>
                );
            })}
            <span className="w-px my-[7px] mx-1 bg-line" aria-hidden="true" />
            <button type="button" className={ITEM} onClick={() => onPause?.()} aria-label="Open the pause menu">
                <Icon name="gear" size={17} />
                Menu
            </button>
        </nav>
    );
}
