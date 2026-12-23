// How to get past the warning each system shows for an app that isn't code-signed.
export default function FirstLaunch() {
    return (
        <section className="border-t border-line pt-8">
            <h2 className="font-display text-[26px] font-bold text-text lg:text-[30px]">First Launch</h2>
            <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-dim">
                DomeBreak isn&apos;t code-signed, so your computer asks you to confirm the first time you open it. You
                do this once per install.
            </p>
            <dl className="mt-6 grid gap-x-12 gap-y-6 md:grid-cols-2">
                <div>
                    <dt className="text-[17px] font-semibold text-text">Mac</dt>
                    <dd className="mt-1.5 text-[16px] leading-relaxed text-dim">
                        Drag DomeBreak to Applications and open it. If macOS says it can&apos;t verify the developer, go
                        to System Settings, then Privacy &amp; Security, scroll down and click{" "}
                        <span className="font-semibold text-text">Open Anyway</span>.
                    </dd>
                </div>
                <div>
                    <dt className="text-[17px] font-semibold text-text">Windows</dt>
                    <dd className="mt-1.5 text-[16px] leading-relaxed text-dim">
                        Run the installer. If Windows SmartScreen warns about an unknown publisher, click{" "}
                        <span className="font-semibold text-text">More info</span>, then{" "}
                        <span className="font-semibold text-text">Run anyway</span>.
                    </dd>
                </div>
            </dl>
        </section>
    );
}
