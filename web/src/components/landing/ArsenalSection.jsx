import {useEffect, useRef, useState} from "react";
import {ArrowRight, ChevronLeft, ChevronRight} from "lucide-react";
import GameIcon from "../icons/GameIcon.jsx";
import ReachGlobe from "./ReachGlobe.jsx";
import {CATEGORIES_WITH_UNITS, UNIT_COUNT} from "../../constants/wiki/WikiConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";

const EVERYWHERE_KM = 20000;

const km = (n) => `${n.toLocaleString("en-US")} km`;

function reachLine(unit) {
    if (!unit.reach) return "No weapon or radar of its own.";
    if (unit.reach.km >= EVERYWHERE_KM) return "From Washington, it reaches anywhere on Earth.";
    const inner = unit.reach.minKm ? ` It can't hit anything closer than ${km(unit.reach.minKm)}.` : "";
    return `From Washington, it reaches ${km(unit.reach.km)}.${inner}`;
}

// Every unit in the game as a hand of cards, one category at a time, with the chosen one's
// reach drawn to scale.
export default function ArsenalSection() {
    const [category, setCategory] = useState(CATEGORIES_WITH_UNITS[0]);
    const [unit, setUnit] = useState(CATEGORIES_WITH_UNITS[0].units[0]);
    const stripRef = useRef(null);
    const [spills, setSpills] = useState(false);

    // The arrows show only when there are cards past the edge.
    useEffect(() => {
        const strip = stripRef.current;
        const measure = () => setSpills(strip.scrollWidth > strip.clientWidth + 2);
        const watcher = new ResizeObserver(measure);
        watcher.observe(strip);
        measure();
        return () => watcher.disconnect();
    }, [category]);

    const openCategory = (c) => {
        setCategory(c);
        setUnit(c.units[0]);
        stripRef.current?.scrollTo({left: 0});
    };
    const slide = (way) =>
        stripRef.current?.scrollBy({left: way * stripRef.current.clientWidth * 0.8, behavior: "smooth"});

    const stats = [
        ["Cost", `${unit.cost} pts`],
        ["Build time", `${unit.buildTime} s`],
        ["Upkeep", `${unit.upkeep} pts/s`],
        ["Hit points", unit.hp],
        // The wing is a sentence of its own, too long for a cell.
        ...unit.stats.filter(([k]) => k !== "Fields the wing"),
    ].slice(0, 10);
    const wing = unit.stats.find(([k]) => k === "Fields the wing")?.[1];

    return (
        <section id="features" className="db-section">
            <div className="db-section-head">
                <div>
                    <h2 className="db-h2">The Arsenal</h2>
                    <p className="db-lede">
                        {UNIT_COUNT} units and buildings, with the same prices, ranges and odds the game runs on.
                    </p>
                </div>
                <a href="#/wiki" className="db-link">
                    Compare All {UNIT_COUNT} In The Wiki
                    <ArrowRight size={16} />
                </a>
            </div>

            <div role="group" aria-label="Unit category" className="db-tabs mt-7 gap-6 lg:gap-8">
                {CATEGORIES_WITH_UNITS.map((c) => (
                    <button
                        key={c.id}
                        type="button"
                        aria-pressed={c.id === category.id}
                        onClick={() => openCategory(c)}
                        className="db-tab py-3 text-[15px] font-semibold"
                    >
                        {c.label}
                    </button>
                ))}
            </div>

            <div className="relative mt-5">
                <div ref={stripRef} role="group" aria-label={`${category.label} units`} className="db-strip">
                    {category.units.map((u) => (
                        <button
                            key={u.id}
                            type="button"
                            aria-pressed={u.id === unit.id}
                            onClick={() => setUnit(u)}
                            className={cn("db-unit-card db-cut", u.id === unit.id && "is-selected")}
                        >
                            <span className="db-unit-art">
                                <GameIcon name={u.icon} size={44} />
                            </span>
                            <span className="db-unit-name">{u.label}</span>
                            <span className="db-unit-cost">{u.cost} pts</span>
                        </button>
                    ))}
                </div>
                {spills && (
                    <div className="mt-3 hidden justify-end gap-2 lg:flex">
                        <button type="button" onClick={() => slide(-1)} aria-label="Earlier units" className="db-arrow">
                            <ChevronLeft size={18} />
                        </button>
                        <button type="button" onClick={() => slide(1)} aria-label="More units" className="db-arrow">
                            <ChevronRight size={18} />
                        </button>
                    </div>
                )}
            </div>

            <div aria-live="polite" className="db-inspect db-cut">
                <div className="db-inspect-globe">
                    <ReachGlobe reach={unit.reach} className="h-[260px] lg:h-full" />
                </div>
                <div className="db-inspect-words">
                    <h3 className="font-display text-[26px] font-bold leading-tight text-text lg:text-[30px]">
                        {unit.label}
                    </h3>
                    <p className="mt-2 text-[16px] leading-relaxed text-soft">{unit.summary || category.blurb}</p>
                    <p className="mt-3 text-[15px] leading-relaxed text-dim">{reachLine(unit)}</p>
                    {wing && (
                        <p className="mt-3 text-[15px] leading-relaxed text-dim">
                            Carries: {wing.split(" · ").join(", ")}.
                        </p>
                    )}
                    <dl className="db-stats">
                        {stats.map(([k, v]) => (
                            <div key={k}>
                                <dt>{k}</dt>
                                <dd>{v}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </div>
        </section>
    );
}
