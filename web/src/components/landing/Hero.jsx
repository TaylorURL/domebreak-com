import {cn} from "../../utils/styles/ClassNameUtility.js";
import {container} from "../../constants/styles/VariantConstants.js";
import {REQUIREMENTS} from "../../constants/downloads/RequirementConstants.js";
import {HERO_PLAY_ID} from "../../constants/navigation/NavConstants.js";
import HeroGlobe from "./HeroGlobe.jsx";
import PlayCTA from "./PlayCTA.jsx";

export default function Hero() {
    return (
        <section id="top" className="relative flex min-h-[max(100svh,600px)] flex-col justify-end overflow-hidden">
            <HeroGlobe />
            <div aria-hidden className="db-hero-shade pointer-events-none absolute inset-0" />
            <div className={cn(container(), "relative pb-10 md:pb-16")}>
                <div className="max-w-[560px]">
                    <h1 className="text-[clamp(2.25rem,4.2vw,3.75rem)] leading-[1.02] font-semibold tracking-[-0.025em] text-balance">
                        Defend a nation on the real world map
                    </h1>
                    <p className="mt-5 max-w-[470px] text-[17px] leading-[1.55] text-soft md:text-[18px]">
                        DomeBreak is a real-time strategy game of missile defense. Track what is coming, shoot it down,
                        and strike back.
                    </p>
                    <div className="mt-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
                        <PlayCTA id={HERO_PLAY_ID} />
                        <p className="text-[14px] leading-[1.45] text-dim">
                            Free with an account.
                            <br />
                            {REQUIREMENTS}
                        </p>
                    </div>
                </div>
            </div>
        </section>
    );
}
