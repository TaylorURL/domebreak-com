import {cn} from "../../utils/styles/ClassNameUtility.js";
import {button, container, ctaRow} from "../../constants/styles/VariantConstants.js";
import {REQUIREMENTS, UNSIGNED_NOTE} from "../../constants/downloads/RequirementConstants.js";
import {useAccount} from "../../hooks/accounts/useAccount.js";
import GlobePicture from "./GlobePicture.jsx";

export default function PlaySection({onSignIn}) {
    const {signedIn} = useAccount();
    return (
        <section id="play" className="relative scroll-mt-16 overflow-hidden border-t border-line">
            <div id="get-started" className="absolute top-0 scroll-mt-16" />
            <div className={cn(container(), "relative z-10 pt-20 text-center md:pt-28")}>
                <h2 className="text-[clamp(1.75rem,3.3vw,3rem)] leading-[1.08] font-semibold tracking-[-0.02em] text-balance">
                    Take command of a nation
                </h2>
                <p className="mx-auto mt-5 max-w-[500px] text-[17px] leading-[1.55] text-balance text-soft">
                    DomeBreak is free. One account signs you in to the game and this site.
                </p>
                <div className={cn(ctaRow({align: "center"}), "mt-8")}>
                    {signedIn ? (
                        <a href="#/download" className={button({variant: "primary", size: "lg"})}>
                            Download DomeBreak
                        </a>
                    ) : (
                        <>
                            <button
                                type="button"
                                onClick={() => onSignIn("signup")}
                                className={button({variant: "primary", size: "lg"})}
                            >
                                Create Free Account
                            </button>
                            <button type="button" onClick={() => onSignIn("signin")} className={button({size: "lg"})}>
                                Sign In
                            </button>
                        </>
                    )}
                </div>
                <p className="mx-auto mt-6 max-w-[460px] text-[14px] leading-[1.55] text-balance text-dim">
                    {REQUIREMENTS} {UNSIGNED_NOTE}
                </p>
            </div>
            <div className="db-dusk">
                <GlobePicture name="dusk" alt="" width={1440} height={720} />
            </div>
        </section>
    );
}
