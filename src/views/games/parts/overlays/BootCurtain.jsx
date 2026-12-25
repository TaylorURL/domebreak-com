import Flag from "../../../../components/icons/Flag.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// Covers the map until it is drawn and centered on the capital, then fades out.
export default function BootCurtain({booting, myNation}) {
    return (
        <div
            className={cn(
                "absolute inset-0 z-60 grid place-items-center bg-bg transition-opacity duration-[520ms] ease-out-db",
                !booting && "opacity-0 pointer-events-none",
            )}
            aria-hidden={!booting}
        >
            <div className="text-center motion-safe:animate-[dbRowIn_500ms_var(--ease-out)_both]">
                {/* flag-icons sizes the flag from the font size and overrides width
                    classes, so the wrapper's font size sets it. */}
                {myNation?.iso && (
                    <span className="flex justify-center text-[40px]">
                        <Flag iso={myNation.iso} />
                    </span>
                )}
                <div className="mt-4 text-[24px] font-semibold tracking-tight text-text">
                    {myNation?.name || "Command"}
                </div>
                <div className="mt-1.5 text-[12px] text-dim">Establishing theater command</div>
                <div className="db-boot-bar w-[190px] h-0.5 mt-[22px] mx-auto bg-line overflow-hidden">
                    <i />
                </div>
            </div>
        </div>
    );
}
