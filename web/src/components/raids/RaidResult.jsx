import {RotateCcw} from "lucide-react";
import PlayCTA from "../landing/PlayCTA.jsx";
import {button} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {HIT_RULE, raidAdvice, raidTally, raidVerdict} from "../../utils/raids/RaidWordsUtility.js";

export default function RaidResult({state, onAgain}) {
    const advice = raidAdvice(state);
    return (
        <div tabIndex={-1} className={cn("db-raid-result db-cut", state.held ? "is-held" : "is-lost")}>
            <div className="min-w-0">
                <h2 className="font-display text-[26px] font-bold leading-none text-text lg:text-[32px]">
                    {raidVerdict(state)}
                </h2>
                <p className="mt-2 text-[14px] leading-snug text-dim lg:text-[15px]">
                    {raidTally(state)} {HIT_RULE}
                </p>
                {advice && <p className="mt-1 text-[14px] leading-snug text-dim lg:text-[15px]">{advice}</p>}
            </div>
            <div className="db-raid-result-actions">
                <PlayCTA />
                <button type="button" onClick={onAgain} className={button({variant: "default", size: "lg"})}>
                    <RotateCcw size={15} />
                    Try Again
                </button>
            </div>
        </div>
    );
}
