import {useEffect} from "react";
import {Loader2} from "lucide-react";
import Nav from "../../components/layout/Nav.jsx";
import Footer from "../../components/layout/Footer.jsx";
import FirstLaunch from "../../components/downloads/FirstLaunch.jsx";
import {SYSTEMS} from "../../constants/releases/RequirementConstants.js";
import {button} from "../../constants/styles/VariantConstants.js";

// Shown instead of downloads to signed-out visitors. `checking` shows a quiet wait, so a
// signed-in visitor never sees "locked" flash.
export default function DownloadLockedView({onSignIn, onShowShortcuts, checking = false}) {
    useEffect(() => {
        window.scrollTo({top: 0, behavior: "auto"});
    }, []);

    return (
        <div className="relative flex min-h-dvh flex-col bg-bg text-text">
            <Nav onSignIn={onSignIn} />

            <main className="flex-1 pt-14 lg:pt-16">
                <div className="db-section">
                    {checking ? (
                        <div className="flex min-h-[50vh] flex-col items-start justify-center">
                            <Loader2 size={26} className="animate-spin text-cyan" />
                            <h1 className="mt-5 text-[34px] font-bold leading-tight lg:text-[46px]">One Moment</h1>
                            <p className="mt-2 text-[17px] text-dim">
                                Confirming your session before the download links load.
                            </p>
                        </div>
                    ) : (
                        <>
                            <div className="db-get db-get-download">
                                <div>
                                    <h1 className="text-[38px] font-bold leading-[1.02] lg:text-[60px] lg:leading-[0.98]">
                                        Download DomeBreak
                                    </h1>
                                    <p className="mt-4 max-w-[46ch] text-[17px] leading-relaxed text-soft lg:text-[18px]">
                                        It&apos;s free for Mac and Windows. Make an account to get the installer, then
                                        sign in to the game with the same one.
                                    </p>
                                    <div className="mt-7 flex flex-col gap-3 sm:flex-row">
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
                                            className={button({variant: "default", size: "lg"})}
                                        >
                                            Sign In
                                        </button>
                                    </div>
                                    <div className="mt-9">
                                        <figure className="db-shot">
                                            <picture>
                                                <source
                                                    media="(max-width: 767px)"
                                                    srcSet="/shots/dome-cover-65b6bb-phone.webp"
                                                    width="900"
                                                    height="720"
                                                />
                                                <img
                                                    src="/shots/dome-map-e16f61-900w.webp"
                                                    srcSet="/shots/dome-map-e16f61-900w.webp 900w, /shots/dome-map-e16f61-1600w.webp 1600w"
                                                    sizes="(min-width: 1024px) 612px, 100vw"
                                                    alt="Defense domes and military units over the eastern United States on the game map"
                                                    width="1600"
                                                    height="1000"
                                                    decoding="async"
                                                />
                                            </picture>
                                        </figure>
                                    </div>
                                </div>
                                <FirstLaunch systems={SYSTEMS} />
                            </div>
                        </>
                    )}
                </div>
            </main>

            <Footer onShowShortcuts={onShowShortcuts} />
        </div>
    );
}
