import {cn} from "../../utils/styles/ClassNameUtility.js";
import {container} from "../../constants/styles/VariantConstants.js";
import Moments from "./Moments.jsx";

export default function Doctrine() {
    return (
        <section id="doctrine" className="scroll-mt-16 border-t border-line">
            <div className={cn(container(), "grid gap-6 py-16 md:grid-cols-12 md:gap-8 md:py-20")}>
                <h2 className="text-[clamp(1.75rem,3.3vw,3rem)] leading-[1.08] font-semibold tracking-[-0.02em] text-balance md:col-span-7">
                    Choose from 222 nations and face up to 11 rivals.
                </h2>
                <p className="text-[17px] leading-[1.6] text-pretty text-dim md:col-span-5 md:pt-2 lg:col-span-4 lg:col-start-9">
                    Your cities sit where they do in the real world, and the farther away a missile is launched, the
                    longer it takes to arrive.
                </p>
            </div>
            <Moments />
        </section>
    );
}
