import {ArrowDown} from "lucide-react";
import PlayCTA from "../../../components/landing/PlayCTA.jsx";
import {button, textLink} from "../../../constants/styles/VariantConstants.js";
import {scrollToId} from "../../../utils/navigation/NavigationUtility.js";
import {STRIKE} from "../../../utils/strikes/StrikeTimelineUtility.js";
import {cn} from "../../../utils/styles/ClassNameUtility.js";

export default function HeroIntro({onSignIn}) {
    return (
        <section className="story-column flex flex-col justify-center pt-8 pb-7 lg:min-h-[calc(100svh-var(--header))] lg:py-14">
            <h1 className="text-page leading-[1.02] tracking-[-0.01em]">
                Three missiles.
                <br />
                {Math.round(-STRIKE.start)} seconds.
            </h1>
            <p className="mt-4 max-w-[25rem] text-[17px] leading-[1.5] text-dim lg:mt-6 lg:text-[18px]">
                DomeBreak is a free strategy game of missile defense for Mac and Windows, played on the real world map.
                Build the shield that stops them, then decide how to answer.
            </p>
            <div className="mt-6 flex gap-3 lg:mt-8">
                <PlayCTA className="max-sm:flex-1" />
                <button
                    type="button"
                    onClick={() => scrollToId("doctrine")}
                    className={cn(button({size: "lg"}), "max-sm:flex-1")}
                >
                    Follow The Attack
                    <ArrowDown size={16} aria-hidden />
                </button>
            </div>
            <p className="mt-5 text-[14px] text-dim max-lg:hidden">
                You need a free account to play.{" "}
                <button type="button" onClick={() => onSignIn("signup")} className={textLink()}>
                    Create One
                </button>
            </p>
        </section>
    );
}
