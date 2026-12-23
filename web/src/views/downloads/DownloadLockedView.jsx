import {useEffect} from "react";
import Nav from "../../components/layout/Nav.jsx";
import Footer from "../../components/layout/Footer.jsx";
import GlobePicture from "../../components/landing/GlobePicture.jsx";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {button, container, ctaRow} from "../../constants/styles/VariantConstants.js";
import {UNSIGNED_NOTE} from "../../constants/downloads/RequirementConstants.js";

const FACTS = [
    {term: "Mac", detail: "macOS 13 or later, on Apple Silicon or Intel."},
    {term: "Windows", detail: "Windows 10 or later, on x64 or ARM64."},
    {term: "First launch", detail: UNSIGNED_NOTE},
];

// Shown instead of the installers to signed-out visitors. `checking` holds the buttons back, so a signed-in
// visitor never sees them flash.
export default function DownloadLockedView({onSignIn, onShowShortcuts, checking = false}) {
    useEffect(() => {
        window.scrollTo({top: 0, behavior: "auto"});
    }, []);

    return (
        <div className="relative min-h-dvh bg-bg text-text">
            <Nav onSignIn={onSignIn} />

            <main className="relative overflow-hidden">
                <div className="db-download-globe">
                    <GlobePicture name="dusk" alt="" width={1440} height={720} first />
                </div>
                <div
                    className={cn(
                        container(),
                        "relative grid gap-12 pt-28 pb-[300px] md:min-h-[min(100svh,860px)] md:grid-cols-12 md:gap-8 md:pt-40 md:pb-28",
                    )}
                >
                    <div className="md:col-span-7">
                        <h1 className="max-w-[560px] text-[clamp(2.25rem,4.2vw,3.75rem)] leading-[1.02] font-semibold tracking-[-0.025em] text-balance">
                            Download DomeBreak
                        </h1>
                        <p className="mt-5 max-w-[460px] text-[17px] leading-[1.55] text-soft">
                            The game is free. Create an account to get the installers. The same account signs you in
                            inside the game.
                        </p>
                        <div className="mt-8 sm:min-h-12" aria-live="polite">
                            {checking ? (
                                <p className="flex min-h-12 items-center text-[16px] text-dim">
                                    Checking your account...
                                </p>
                            ) : (
                                <div className={ctaRow()}>
                                    <button
                                        type="button"
                                        onClick={() => onSignIn("signup")}
                                        className={button({variant: "primary", size: "lg"})}
                                    >
                                        Create Free Account
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onSignIn("signin")}
                                        className={button({size: "lg"})}
                                    >
                                        Sign In
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    <dl className="self-start rounded-lg border border-line bg-panel-94 px-6 md:col-span-5 lg:col-span-4 lg:col-start-9">
                        {FACTS.map(({term, detail}) => (
                            <div key={term} className="border-t border-line py-5 first:border-t-0">
                                <dt className="text-[16px] font-semibold">{term}</dt>
                                <dd className="mt-1 text-[15px] leading-[1.5] text-pretty text-dim">{detail}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </main>

            <Footer onShowShortcuts={onShowShortcuts} />
        </div>
    );
}
