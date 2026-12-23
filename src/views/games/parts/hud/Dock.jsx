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
    "relative w-full h-[52px] flex flex-col items-center justify-center gap-[3px] text-[13px] font-semibold leading-none text-dim border-b border-line transition-[color,background-color] duration-[var(--dur-fast)] ease-out-db hover:text-text hover:bg-raise focus-visible:outline-offset-[-3px]";

// The rail down the right edge that opens the drawers. Items show their name and key, so they need no
// tooltip. `children` is the layout menu, which stays when the drawers go away at the end of a match.
export default function Dock({panel, keys, onPanel, onPause, bare, children}) {
    const K = resolveKeys(keys);
    return (
        <nav
            data-hud-fixed=""
            className="db-hud-panel absolute right-4 top-[72px] z-7 w-[64px] flex flex-col items-center pointer-events-auto"
            aria-label="Command"
        >
            {!bare &&
                DOCK_ITEMS.map((it) => {
                    const on = panel === it.id;
                    return (
                        <button
                            type="button"
                            key={it.id}
                            className={cn(
                                ITEM,
                                "first:rounded-tr-[var(--cut)]",
                                on && "bg-accent-fill text-accent-ink hover:bg-accent-fill",
                            )}
                            onClick={() => onPanel?.(it.id)}
                            aria-pressed={on}
                        >
                            {K[it.id] && (
                                <span
                                    className={cn(
                                        "absolute left-[5px] top-[4px] font-mono text-[12px] leading-none",
                                        on ? "text-accent-ink" : "text-faint",
                                    )}
                                    aria-hidden="true"
                                >
                                    {keyLabel(K[it.id])}
                                </span>
                            )}
                            <Icon name={it.icon} size={21} />
                            {it.label}
                        </button>
                    );
                })}
            {!bare && (
                <button type="button" className={ITEM} onClick={() => onPause?.()} aria-label="Open the pause menu">
                    <Icon name="gear" size={21} />
                    Menu
                </button>
            )}
            {children}
        </nav>
    );
}
