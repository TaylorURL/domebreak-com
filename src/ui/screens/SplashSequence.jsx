// Boot splash: TaylorURL publisher card, then the solo-developer credit over
// the boot bar. The publisher plate keeps its light ground because the mark is
// blue-on-white artwork; the credit beat is black.
// Skippable at any moment (click or any key) and honors reduced motion with
// instant cuts instead of fades.
import {useCallback, useEffect, useRef, useState} from "react";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {useWindowEvent} from "../../hooks/lifecycle/useWindowEvent.js";

const LOGO_MS = 2600;
const CREDIT_MS = 2300;
const REDUCED_MS = 1300;

export default function SplashSequence({reduceMotion, onDone}) {
    const [step, setStep] = useState(0); // 0 = logo card, 1 = credit card
    const done = useRef(false);
    const finish = useCallback(() => {
        if (done.current) return;
        done.current = true;
        onDone();
    }, [onDone]);

    useEffect(() => {
        const hold = reduceMotion ? REDUCED_MS : step === 0 ? LOGO_MS : CREDIT_MS;
        const t = setTimeout(() => (step === 0 ? setStep(1) : finish()), hold);
        return () => clearTimeout(t);
    }, [step, reduceMotion, finish]);

    useWindowEvent(["keydown", "pointerdown"], finish);

    const cardCls = cn(
        "text-center motion-reduce:animate-none",
        reduceMotion ? "animate-none" : "animate-[dbSplashIn_700ms_var(--ease-out-db)_both]",
    );
    return (
        <div
            className={cn(
                "fixed inset-0 z-[1000] grid place-items-center cursor-pointer",
                step === 0 ? "bg-[#f4f6f8]" : "bg-bg",
            )}
        >
            {step === 0 ? (
                <div className={cardCls} key="logo">
                    <img
                        className="w-[min(340px,64vw)] block mx-auto [margin:-74px_auto_-84px]"
                        src="/brand/taylorurl-logo.png"
                        alt="TaylorURL"
                    />
                    <div className="mt-0.5 text-[13px] font-medium text-[#6a7280]">A TaylorURL game</div>
                </div>
            ) : (
                <div className={cardCls} key="credit">
                    <div className="text-[13px] font-medium text-dim">Made solo by</div>
                    <div className="mt-2.5 text-[34px] font-semibold tracking-[-0.01em] text-text">Trenton Taylor</div>
                    <div
                        className="db-boot-bar w-[190px] h-[3px] mt-[26px] mx-auto bg-line overflow-hidden"
                        aria-hidden="true"
                    >
                        <i />
                    </div>
                </div>
            )}
            <div
                className="absolute bottom-5 left-0 right-0 text-center text-[11px] font-medium text-faint"
                role="button"
                tabIndex={0}
                aria-label="Skip intro"
                onClick={finish}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        finish();
                    }
                }}
            >
                Press any key to skip
            </div>
        </div>
    );
}
