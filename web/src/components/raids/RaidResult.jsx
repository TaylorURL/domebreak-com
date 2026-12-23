import {RotateCcw} from "lucide-react";
import PlayCTA from "../landing/PlayCTA.jsx";
import {button} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {HIT_RULE, raidAdvice, raidLosses, raidStopped, raidVerdict} from "../../utils/raids/RaidWordsUtility.js";

export default function RaidResult({state, onAgain}) {
    return (
        <div tabIndex={-1} className={cn("db-raid-result db-cut", state.held ? "is-held" : "is-lost")}>
            <div>
                <h2 className="font-display text-[26px] font-bold leading-none text-text xl:text-[32px]">
                    {raidVerdict(state)}
                </h2>
                <p className="mt-2 text-[15px] font-semibold leading-snug text-text">{raidStopped(state)}</p>
            </div>
            <div className="db-raid-result-actions">
                <PlayCTA />
                <button type="button" onClick={onAgain} className={button({variant: "default", size: "lg"})}>
                    <RotateCcw size={15} />
                    Try Again
                </button>
            </div>
            <p className="text-[14px] leading-snug text-dim xl:text-[15px]">
                {[raidLosses(state), HIT_RULE, raidAdvice(state)].filter(Boolean).join(" ")}
            </p>
        </div>
    );
}
