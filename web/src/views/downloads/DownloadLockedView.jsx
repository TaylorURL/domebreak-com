import {useEffect} from "react";
import {Loader2} from "lucide-react";
import Nav from "../../components/layout/Nav.jsx";
import Footer from "../../components/layout/Footer.jsx";
import {button, container} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";

const SYSTEMS = [
    {
        name: "Mac",
        needs: "macOS 13 or later",
        builds: "Apple Silicon and Intel",
        steps: [
            "Drag DomeBreak to Applications and open it.",
            "If macOS says it can't verify the developer, open System Settings, then Privacy & Security.",
            "Scroll down and click Open Anyway.",
        ],
    },
    {
        name: "Windows",
        needs: "Windows 10 or later",
        builds: "x64 and ARM64",
        steps: [
            "Run the installer.",
            "If Windows SmartScreen warns about an unknown publisher, click More info.",
            "Click Run anyway.",
        ],
    },
];

// Shown instead of downloads to signed-out visitors. `checking` only holds the buttons back, so a signed-in visitor
// never sees a wrong offer flash by.
export default function DownloadLockedView({onSignIn, onShowShortcuts, checking = false}) {
    useEffect(() => {
        window.scrollTo({top: 0, behavior: "auto"});
    }, []);

    return (
        <div className="relative min-h-dvh bg-bg text-text">
            <Nav onSignIn={onSignIn} />
            <main className="pt-[var(--header)]">
                <div className={cn(container(), "pt-14 pb-[var(--section)] lg:pt-20")}>
                    <div className="grid gap-8 lg:grid-cols-2 lg:gap-16">
                        <h1 className="text-page leading-[1.02] tracking-[-0.01em]">Download DomeBreak</h1>
                        <div>
                            <p className="max-w-[32rem] text-[18px] leading-[1.5] text-dim">
                                The game is free. Create an account to get the installer, then sign in to the game with
                                the same one.
                            </p>
                            <div className="mt-7 flex min-h-12 flex-col gap-3 sm:flex-row">
                                {checking ? (
                                    <p role="status" className="flex items-center gap-3 text-[15px] text-dim">
                                        <Loader2
                                            size={18}
                                            className="animate-spin motion-reduce:animate-none"
                                            aria-hidden
                                        />
                                        Checking your account
                                    </p>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => onSignIn("signup")}
                                            className={button({variant: "primary", size: "lg"})}
                                        >
                                            Create A Free Account
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onSignIn("signin")}
                                            className={button({size: "lg"})}
                                        >
                                            Sign In
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="mt-16 grid border-t border-line-2 lg:mt-24 lg:grid-cols-2">
                        {SYSTEMS.map((system) => (
                            <section
                                key={system.name}
                                className="border-b border-line py-8 lg:odd:border-r lg:odd:pr-8 lg:even:pl-8"
                            >
                                <h2 className="text-section leading-none">{system.name}</h2>
                                <p className="mt-4 text-[17px] font-semibold">{system.needs}</p>
                                <p className="mt-1 text-[16px] text-dim">{system.builds}</p>
                                <h3 className="mt-8 text-[17px]">The first time you open it</h3>
                                <ol className="mt-3">
                                    {system.steps.map((step, i) => (
                                        <li
                                            key={step}
                                            className="flex gap-4 border-t border-line py-3 text-[16px] leading-snug text-dim"
                                        >
                                            <span className="font-mono text-[14px] leading-[22px] text-text">
                                                {i + 1}
                                            </span>
                                            {step}
                                        </li>
                                    ))}
                                </ol>
                            </section>
                        ))}
                    </div>
                    <p className="mt-6 max-w-[44rem] text-[15px] leading-relaxed text-dim">
                        DomeBreak is not code-signed, which is why your computer asks. You confirm it once per install.
                    </p>
                </div>
            </main>
            <Footer onShowShortcuts={onShowShortcuts} />
        </div>
    );
}
