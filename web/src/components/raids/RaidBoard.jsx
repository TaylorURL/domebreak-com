import {cn} from "../../utils/styles/ClassNameUtility.js";

// The map itself: a still picture first, the live canvas over it once it has loaded, and one
// real button per city so the raid can be played from a keyboard.
export default function RaidBoard({canvasRef, state, ready, onTap, onHover, onLeave, onCity}) {
    const at = (e) => {
        const box = canvasRef.current.getBoundingClientRect();
        return [e.clientX - box.left, e.clientY - box.top];
    };
    const choosing = state.phase === "planning" && !state.demo && state.selected;

    return (
        <div className="db-raid-board">
            <picture>
                <source
                    media="(min-width: 1024px)"
                    srcSet="/shots/east-coast-wide-9ef6b3.webp"
                    width="1440"
                    height="899"
                />
                <img
                    src="/shots/east-coast-tall-9d736d.webp"
                    alt="Missiles crossing the Atlantic toward the American East Coast, with three domes of interceptors standing over it"
                    width="780"
                    height="722"
                    fetchPriority="high"
                    className="db-raid-still"
                />
            </picture>
            <canvas
                ref={canvasRef}
                aria-hidden
                onClick={(e) => onTap(...at(e))}
                onPointerMove={(e) => e.pointerType === "mouse" && onHover(...at(e))}
                onPointerLeave={onLeave}
                className={cn("db-raid-canvas", ready && "is-ready", choosing && "is-choosing")}
            />
            <div role="group" aria-label="Cities on the East Coast" className="pointer-events-none absolute inset-0">
                {state.cities.map((c) => (
                    <button
                        key={c.id}
                        type="button"
                        disabled={!choosing && !state.demo}
                        // A mouse or finger means the exact spot; a keyboard means the city.
                        onClick={(e) => (e.detail ? onTap(...at(e)) : onCity(c.id))}
                        onPointerMove={(e) => e.pointerType === "mouse" && onHover(...at(e))}
                        aria-label={`Place the battery near ${c.label}. ${c.inbound} ${c.inbound === 1 ? "missile" : "missiles"} inbound.`}
                        style={{left: c.x, top: c.y}}
                        className={cn("db-raid-city", c.share <= 0 && "is-fallen")}
                    >
                        <span className="db-raid-name">
                            {c.label}
                            {!state.demo && (
                                <span aria-hidden className="db-raid-pips">
                                    {Array.from({length: c.inbound}, (_, i) => (
                                        <i key={i} />
                                    ))}
                                </span>
                            )}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}
