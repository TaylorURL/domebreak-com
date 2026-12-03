// An explosion animation. It uses only transform and opacity so many can play at once, and it must finish
// within the 850ms after which GameView and AttractSim remove it.

// Eight sparks with set distances and sizes, worked out once so they look the same every time.
const SPARKS = Array.from({length: 8}, (_, i) => ({
    a: Math.round(i * 137.5) % 360,
    dist: 7 + (i % 3) * 3, // 7 / 10 / 13 px throw
    sz: 1.5 + ((i * 7) % 3) * 0.6, // 1.5 / 2.1 / 2.7 px
    delay: 60 + (i % 4) * 12, // slight stagger, ms
}));

export default function Explosion({kind = "hit"}) {
    return (
        <div className={`db-boom ${kind}`}>
            <span className="db-boom-flash" />
            <span className="db-boom-ring" />
            <span className="db-boom-ring r2" />
            <span className="db-boom-ring r3" />
            <span className="db-boom-fire f1" />
            <span className="db-boom-fire f2" />
            <span className="db-boom-fire f3" />
            <span className="db-boom-core" />
            <span className="db-boom-smoke" />
            <span className="db-boom-smoke s2" />
            {SPARKS.map((s, i) => (
                <i
                    key={i}
                    className="db-boom-spark"
                    style={{
                        "--a": `${s.a}deg`,
                        "--dist": `${s.dist}px`,
                        "--sz": `${s.sz}px`,
                        "--delay": `${s.delay}ms`,
                    }}
                />
            ))}
        </div>
    );
}
