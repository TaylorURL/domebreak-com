import {cn} from "../../utils/styles/ClassNameUtility.js";

const STEPS = {
    Mac: (
        <>
            Drag DomeBreak to Applications and open it. If macOS says it can&apos;t verify the developer, go to System
            Settings, then Privacy &amp; Security, scroll down and click{" "}
            <span className="font-semibold text-text">Open Anyway</span>.
        </>
    ),
    Windows: (
        <>
            Run the installer. If Windows SmartScreen warns about an unknown publisher, click{" "}
            <span className="font-semibold text-text">More info</span>, then{" "}
            <span className="font-semibold text-text">Run anyway</span>.
        </>
    ),
};

// How to get past the warning each system shows for an app that isn't code-signed. Given
// `systems`, it also says what each one needs, for a visitor who can't see the installers yet.
export default function FirstLaunch({systems}) {
    return (
        <section className={cn(!systems && "border-t border-line pt-8")}>
            <h2 className="font-display text-[26px] font-bold leading-tight text-text lg:text-[30px]">
                {systems ? "What You Need" : "First Launch"}
            </h2>
            <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-dim">
                DomeBreak isn&apos;t code-signed, so your computer asks you to confirm the first time you open it. You
                do this once per install.
            </p>
            <dl className={cn("mt-6 grid gap-6", !systems && "gap-x-12 md:grid-cols-2")}>
                {Object.entries(STEPS).map(([name, steps]) => {
                    const system = systems?.find((s) => s.name === name);
                    return (
                        <div key={name} className={cn(system && "border-t border-line pt-5")}>
                            <dt className="font-display text-[20px] font-semibold text-text">{name}</dt>
                            {system && (
                                <dd className="mt-1 text-[16px] font-semibold leading-relaxed text-text">
                                    {system.needs}
                                    <span className="block font-normal text-soft">{system.installers}</span>
                                </dd>
                            )}
                            <dd className="mt-1.5 text-[16px] leading-relaxed text-dim">{steps}</dd>
                        </div>
                    );
                })}
            </dl>
        </section>
    );
}
