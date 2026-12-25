import Icon from "../../../components/icons/Icon.jsx";
import GameRulesForm from "../../../components/rules/GameRulesForm.jsx";
import {cn} from "../../../utils/styles/ClassNameUtility.js";

// The match rules in one line, and the form that opens under it.
export default function LobbyRules({rules, rulesOpen, setRulesOpen, onRulesChange}) {
    return (
        <>
            <button
                type="button"
                className={cn(
                    "w-full flex items-center justify-between gap-2 px-3 py-2 border border-line bg-bg-2 text-left transition-colors duration-[var(--dur-fast)] hover:border-line-2",
                    rulesOpen && "border-accent bg-accent-soft",
                )}
                onClick={() => setRulesOpen((o) => !o)}
                aria-expanded={rulesOpen}
                aria-controls="db-lobby-rules"
            >
                <span className="flex flex-col">
                    <span className="text-[11px] font-medium text-faint">Game Rules</span>
                    <span className="text-[12px] text-dim">
                        {rules.activeCount} nations · {rules.startPoints} pts ·{" "}
                        {Math.round(rules.dominationPopFrac * 100)}% dom · {rules.playerGraceSec}s grace
                    </span>
                </span>
                <Icon
                    name="chevron-down"
                    size={14}
                    className={cn("text-dim transition-transform", rulesOpen && "rotate-180")}
                />
            </button>
            {rulesOpen && (
                <div
                    id="db-lobby-rules"
                    className="db-card-scroll max-h-[46vh] overflow-y-auto border border-line bg-bg-2 p-3"
                >
                    <GameRulesForm mode="mp" rules={rules} onChange={onRulesChange} />
                    <p className="mt-2 text-[11px] text-faint">Shared with the whole war room.</p>
                </div>
            )}
        </>
    );
}
