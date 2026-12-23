import Icon from "../../../../components/icons/Icon.jsx";
import {keyLabel, resolveKeys} from "../../../../utils/keybindings/KeybindingUtility.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// `id` names both the drawer and its key action in KEY_ACTIONS, so the badge and hotkey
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
    "relative flex-1 min-w-0 h-[50px] flex flex-col items-center justify-center gap-[4px] border-r border-line last:border-r-0 font-cond text-[13px] font-semibold leading-none text-dim transition-[color,background-color] duration-[var(--dur-fast)] ease-out-db hover:text-text hover:bg-bg-2 focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]";

// The tabs of the command column. Each shows its name and key, so none needs a tooltip.
export default function Dock({panel, keys, onPanel}) {
    const K = resolveKeys(keys);
    return (
        <nav className="flex-none flex border-y border-line -mt-px" aria-label="Command">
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
                        <Icon name={it.icon} size={18} className={on ? "text-accent-hi" : undefined} />
                        {it.label}
                        {K[it.id] && (
                            <span
                                className="absolute right-[5px] top-[4px] font-mono text-[12px] font-medium leading-none text-faint"
                                aria-hidden="true"
                            >
                                {keyLabel(K[it.id])}
                            </span>
                        )}
                    </button>
                );
            })}
        </nav>
    );
}
