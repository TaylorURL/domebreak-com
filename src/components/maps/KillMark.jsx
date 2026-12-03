// The red mark shown when a strike destroys a unit. Explosions are never red, so a kill stands out from a hit.
// It must finish within the 850ms after which explosions are removed.

// Four corner brackets, each flying in from its own diagonal to seat on the target.
// --ox/--oy is the start offset (px, outward); one shared keyframe reads them.
const BRACKETS = [
    {cls: "tl", ox: -7, oy: -7},
    {cls: "tr", ox: 7, oy: -7},
    {cls: "bl", ox: -7, oy: 7},
    {cls: "br", ox: 7, oy: 7},
];

export default function KillMark() {
    return (
        <div className="db-kill">
            <span className="db-kill-flash" />
            <span className="db-kill-ring" />
            {BRACKETS.map((b) => (
                <i key={b.cls} className={`db-kill-br ${b.cls}`} style={{"--ox": `${b.ox}px`, "--oy": `${b.oy}px`}} />
            ))}
            <span className="db-kill-x a" />
            <span className="db-kill-x b" />
        </div>
    );
}
