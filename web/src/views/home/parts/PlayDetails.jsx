import {shotUrl} from "../../../utils/shots/ShotUtility.js";
import PlayCTA from "../../../components/landing/PlayCTA.jsx";
import {button, container, textLink} from "../../../constants/styles/VariantConstants.js";
import {cn} from "../../../utils/styles/ClassNameUtility.js";

const DETAILS = [
    ["Price", "Free. Nothing to buy in the game or on this site."],
    ["Mac", "macOS 13 or later, Apple Silicon or Intel"],
    ["Windows", "Windows 10 or later, x64 or ARM64"],
    ["Account", "One free account for the game and this site"],
    ["First launch", "DomeBreak is not code-signed, so your computer asks you to confirm it once."],
];

export default function PlayDetails({onSignIn}) {
    return (
        <section id="play" className="scroll-mt-[var(--header)] border-t border-line bg-bg">
            <div className="relative h-[220px] overflow-hidden border-b border-line bg-sea sm:h-[300px] lg:h-[380px]">
                <img
                    src={shotUrl("reply-lands-1440w")}
                    srcSet={`${shotUrl("reply-lands-1440w")} 1440w, ${shotUrl("reply-lands-2560w")} 2560w`}
                    sizes="(min-width: 60rem) 100vw, 960px"
                    width="1440"
                    height="420"
                    alt="Chart of the reply two seconds from the silo that fired first"
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover"
                />
            </div>
            <div
                id="get-started"
                className={cn(
                    container(),
                    "grid scroll-mt-[var(--header)] gap-12 py-[var(--section)] lg:grid-cols-2 lg:gap-16",
                )}
            >
                <div>
                    <h2 className="max-w-[14ch] text-section leading-[1.06]">Your city is on the map. Go defend it.</h2>
                    <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                        <PlayCTA />
                        <button type="button" onClick={() => onSignIn("signup")} className={button({size: "lg"})}>
                            Create A Free Account
                        </button>
                    </div>
                    <p className="mt-6 text-[15px] text-dim">
                        Been here before?{" "}
                        <button
                            type="button"
                            onClick={() => onSignIn("signin")}
                            className={cn(textLink(), "-my-3 py-3")}
                        >
                            Sign In
                        </button>
                    </p>
                </div>
                <dl className="border-t border-line-2">
                    {DETAILS.map(([name, words]) => (
                        <div
                            key={name}
                            className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 border-b border-line py-3.5"
                        >
                            <dt className="font-display text-[16px] font-semibold">{name}</dt>
                            <dd className="text-[16px] leading-snug text-dim">{words}</dd>
                        </div>
                    ))}
                </dl>
            </div>
        </section>
    );
}
