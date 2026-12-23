import {useId, useRef, useState} from "react";
import {container} from "../../../constants/styles/VariantConstants.js";
import {cn} from "../../../utils/styles/ClassNameUtility.js";

const SCREENS = [
    {
        id: "command-map",
        name: "Command Map",
        words: "Every capital, border and city is where it really is, on a globe you can turn and zoom.",
        alt: "The game's command map centered on North America",
    },
    {
        id: "radar-coverage",
        name: "Radar View",
        words: "Shade the map by radar, defense range, diplomacy or population to find the gap before a rival does.",
        alt: "The game's map shaded by radar coverage over North America",
    },
    {
        id: "battle-plan",
        name: "Battle Plan",
        words: "Pick launchers, choose targets and see each flight path before you commit.",
        alt: "The game's battle planning panel",
    },
    {
        id: "wartime-command",
        name: "War And Budget",
        words: "Industry pays for every silo and interceptor. Overreach, and stability at home goes first.",
        alt: "The game at war, with a missile inbound and the nation's budget along the top",
    },
];

export default function GameScreens() {
    const [at, setAt] = useState(0);
    const tabs = useRef([]);
    const base = useId();
    const shown = SCREENS[at];

    const onKeyDown = (event) => {
        const move = {ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1}[event.key];
        if (!move) return;
        event.preventDefault();
        const next = (at + move + SCREENS.length) % SCREENS.length;
        setAt(next);
        tabs.current[next]?.focus();
    };

    return (
        <section className="border-t border-line bg-bg-2">
            <div className={cn(container(), "py-[var(--section)]")}>
                <h2 className="text-section leading-[1.06]">One map runs the whole war</h2>
                <div className="mt-10 grid gap-8 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-12">
                    <div
                        role="tablist"
                        aria-label="Screens from the game"
                        onKeyDown={onKeyDown}
                        className="grid grid-cols-2 gap-x-4 self-start max-lg:order-2 lg:grid-cols-1"
                    >
                        {SCREENS.map((screen, i) => (
                            <button
                                key={screen.id}
                                ref={(node) => {
                                    tabs.current[i] = node;
                                }}
                                type="button"
                                role="tab"
                                id={`${base}-tab-${i}`}
                                aria-selected={i === at}
                                aria-controls={`${base}-panel`}
                                tabIndex={i === at ? 0 : -1}
                                onClick={() => setAt(i)}
                                className={cn(
                                    "cursor-pointer border-t py-3.5 text-left transition-colors duration-[var(--dur-fast)] lg:py-4",
                                    i === at ? "border-text text-text" : "border-line text-dim hover:text-text",
                                )}
                            >
                                <span className="block font-display text-[18px] font-semibold leading-tight">
                                    {screen.name}
                                </span>
                                <span className="mt-2 block text-[15px] leading-relaxed text-dim max-lg:hidden">
                                    {screen.words}
                                </span>
                            </button>
                        ))}
                    </div>
                    <div
                        role="tabpanel"
                        id={`${base}-panel`}
                        aria-labelledby={`${base}-tab-${at}`}
                        className="min-w-0 max-lg:order-1"
                    >
                        <img
                            key={shown.id}
                            src={`/shots/${shown.id}-1600w.webp`}
                            srcSet={`/shots/${shown.id}-900w.webp 900w, /shots/${shown.id}-1600w.webp 1600w, /shots/${shown.id}.webp 2600w`}
                            sizes="(min-width: 80rem) 888px, 100vw"
                            width="1600"
                            height="1001"
                            alt={shown.alt}
                            loading="lazy"
                            decoding="async"
                            className="block h-auto w-full rounded-sm border border-line bg-sea"
                        />
                        <p className="mt-4 text-[16px] leading-relaxed text-dim lg:hidden">{shown.words}</p>
                    </div>
                </div>
            </div>
        </section>
    );
}
