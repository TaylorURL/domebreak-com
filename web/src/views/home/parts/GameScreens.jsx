import {shotUrl} from "../../../utils/shots/ShotUtility.js";
import {useId, useRef, useState} from "react";
import {container} from "../../../constants/styles/VariantConstants.js";
import {cn} from "../../../utils/styles/ClassNameUtility.js";

const SCREENS = [
    {
        id: "command-map",
        name: "Command Map",
        words: "Real countries, borders and cities, on a globe you can turn and zoom.",
        alt: "The game's command map, with the United States in blue and a mark for every base, battery and ship",
    },
    {
        id: "radar-coverage",
        name: "Radar View",
        words: "Shade the map by radar coverage, defense range, standings or population.",
        alt: "The game's radar view, with the reach of each radar shaded over the United States",
    },
    {
        id: "battle-plan",
        name: "Battle Plan",
        words: "Pick launchers and target nations, and see each flight path drawn on the map.",
        alt: "The game's planning panel, with dashed flight paths from launchers in the United States to targets in Canada",
    },
    {
        id: "wartime-command",
        name: "War And Budget",
        words: "Your economy pays for every silo and battery. Fighting more than one war at once lowers stability at home.",
        alt: "The game at war, with missiles crossing the map, the nation's budget on the left and a timeline of what lands next",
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
                        <picture key={shown.id}>
                            <source
                                media="(max-width: 47.99rem)"
                                srcSet={shotUrl(`${shown.id}-phone`)}
                                width="780"
                                height="842"
                            />
                            <img
                                src={shotUrl(`${shown.id}-1600w`)}
                                srcSet={`${shotUrl(`${shown.id}-900w`)} 900w, ${shotUrl(`${shown.id}-1600w`)} 1600w, ${shotUrl(shown.id)} 2600w`}
                                sizes="(min-width: 80rem) 888px, 100vw"
                                width="1600"
                                height="1000"
                                alt={shown.alt}
                                loading="lazy"
                                decoding="async"
                                className="block h-auto w-full rounded-sm border border-line bg-sea"
                            />
                        </picture>
                        <p className="mt-4 text-[16px] leading-relaxed text-dim lg:hidden">{shown.words}</p>
                    </div>
                </div>
            </div>
        </section>
    );
}
