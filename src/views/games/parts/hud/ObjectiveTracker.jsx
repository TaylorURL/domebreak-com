import {useMemo, useState} from "react";
import FoldButton from "./FoldButton.jsx";
import {useMediaQuery} from "../../../../hooks/lifecycle/useMediaQuery.js";
import Icon from "../../../../components/icons/Icon.jsx";
import {evaluateObjectives} from "../../../../models/worlds/World.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// On a small window it folds to one line until it is opened.
const ROOMY = "(min-width: 1400px) and (min-height: 800px)";

// One goal scans the whole map, so goals are checked once per game second, not every
// frame. The full list is in the Goals drawer.
export default function ObjectiveTracker({world, mySlot, onOpenGoals}) {
    const roomy = useMediaQuery(ROOMY);
    const [open, setOpen] = useState(false);
    const second = Math.floor(world.time);
    const objectives = useMemo(
        () => evaluateObjectives(world, mySlot),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per game second
        [second, mySlot],
    );
    if (!objectives.length) return null;

    const active = objectives.filter((o) => !o.done);
    const doneCount = objectives.length - active.length;
    const current = active[0];
    const next = active[1];
    const queued = Math.max(0, active.length - 2);

    const fold = !roomy && (
        <FoldButton open={open} onToggle={() => setOpen((v) => !v)} label="objective tracker" className="top-[5px]" />
    );
    if (fold && !open)
        return (
            <div
                className="db-hud-panel relative flex items-center gap-2 w-full h-[36px] pl-3 pr-9 text-[13px] pointer-events-auto"
                role="region"
                aria-label="Objective tracker"
            >
                <Icon name="target" size={15} className="flex-none text-text" />
                <span className="min-w-0 truncate font-medium">{current?.title ?? "All objectives complete"}</span>
                <span className="ml-auto flex-none font-mono text-[12px] tabular-nums text-dim">
                    {doneCount}/{objectives.length}
                </span>
                {fold}
            </div>
        );

    return (
        <div
            className="db-hud-panel relative w-full px-3 py-[10px] pointer-events-auto"
            role="region"
            aria-label="Objective tracker"
        >
            <div className="flex items-center gap-2 text-[12px] leading-none text-faint">
                <Icon name="target" size={15} className="text-text" />
                <b className="font-medium text-dim">
                    {current ? `Objective ${objectives.indexOf(current) + 1} of ${objectives.length}` : "Objectives"}
                </b>
                <span className={cn("ml-auto", fold && "mr-6")} aria-live="polite">
                    {doneCount} done
                </span>
            </div>

            {current ? (
                <>
                    <h3 className="mt-[6px] mb-2 font-display text-[17px] font-semibold leading-tight">
                        {current.title}
                    </h3>
                    {current.tasks.map((t, i) => (
                        <div key={t.id} className={cn("flex items-center gap-[10px] text-[13px]", i > 0 && "mt-[6px]")}>
                            <span
                                className={cn(
                                    "relative flex-none grid place-items-center w-[15px] h-[15px] border",
                                    t.done ? "border-good text-good" : "border-line-2 text-transparent",
                                )}
                                aria-hidden="true"
                            >
                                <Icon name="check" size={11} strokeWidth={2.4} />
                            </span>
                            <span className={cn("flex-1 min-w-0 truncate", t.done ? "text-dim" : "text-text")}>
                                {t.label}
                            </span>
                            <span className="flex-none font-mono text-[12px] tabular-nums text-dim">{t.detail}</span>
                        </div>
                    ))}
                    <div
                        className="h-[6px] mt-[9px] bg-line rounded-[1px] overflow-hidden"
                        role="progressbar"
                        aria-label={`${current.title} progress`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(
                            (current.tasks.reduce((a, t) => a + Math.min(1, t.progress || 0), 0) /
                                (current.tasks.length || 1)) *
                                100,
                        )}
                    >
                        <i
                            className="block h-full bg-accent transition-[width] duration-300 ease-out-db"
                            style={{
                                width: `${
                                    (current.tasks.reduce((a, t) => a + Math.min(1, t.progress || 0), 0) /
                                        (current.tasks.length || 1)) *
                                    100
                                }%`,
                            }}
                        />
                    </div>
                </>
            ) : (
                <div className="flex items-center gap-2 mt-2 mb-1 text-good">
                    <Icon name="check" size={14} strokeWidth={2.2} />
                    <span className="text-[13px] font-semibold">All objectives complete</span>
                </div>
            )}

            <button
                type="button"
                className="flex items-center justify-between gap-2 w-full mt-[9px] text-left text-[12px] text-faint transition-colors duration-[var(--dur-fast)] hover:text-text"
                onClick={() => onOpenGoals?.()}
                title="Open the Goals drawer"
            >
                <span className="truncate">
                    {next ? `Next: ${next.title}` : "No next objective"}
                    {queued > 0 && ` · ${queued} queued`}
                </span>
                <Icon name="chevron-down" size={15} className="flex-none -rotate-90" />
            </button>
            {fold}
        </div>
    );
}
