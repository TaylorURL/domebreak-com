// GameView re-renders this about 30 times a second. Each marker is a memo component with
// stable props, so a marker that hasn't changed costs almost nothing.
import {memo, useMemo, useRef} from "react";
import {Marker} from "react-map-gl/maplibre";
import UnitMark from "../../../../components/icons/UnitMark.jsx";
import Explosion from "../../../../components/maps/Explosion.jsx";
import KillMark from "../../../../components/maps/KillMark.jsx";
import FalloutCloud from "../../../../components/maps/FalloutCloud.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {falloutIntensity, UNITS} from "../../../../models/worlds/World.js";
import {plateOf} from "../../../../services/icons/UnitMarkService.js";
import {SOLID} from "../../../../utils/maps/PoliticalTintUtility.js";
import {fmtPct} from "../../../../utils/formatting/FormatUtility.js";

// Pixels a satellite rises per unit of def.orbitLift, so it looks in orbit, not on the map.
const ORBIT_LIFT_PX = 34;

// Which plate a unit's color asks for. White is a transport with leaders aboard.
const SIDE_OF_COLOR = {[SOLID.mine]: "own", [SOLID.ally]: "ally", [SOLID.war]: "hostile", "#ffffff": "command"};

// Heading ticks turn in steps of this many degrees, smoothed by CSS, so a turning unit re-renders
// a few times instead of every frame.
const HEADING_STEP_DEG = 2;

// Quantize a continuously-varying visual input (altitude, fade, intensity) so
// it only changes identity when the difference could actually show on screen.
const quantize = (v, steps) => Math.round(v * steps) / steps;

// Made once so their identity never changes and the Marker memo holds. A selected city
// also gets a ring, since it is a place rather than a thing.
const SELECTION_MARK = (
    <span className="db-sel-mark" aria-hidden="true">
        <i className="tr" />
        <i className="bl" />
    </span>
);
const SELECTED_CITY = (
    <div className="relative grid place-items-center">
        <div className="db-sel-ring" />
        {SELECTION_MARK}
    </div>
);
const CAPTURE_OFFSET = [0, -13];

// Explosions cover the place names but stay under the units, so a burst never hides who is standing beside it.
const BURST_LAYER = {zIndex: 1};
const UNIT_LAYER = {zIndex: 2};

// Capture badge. Progress is a whole percent, so it re-renders only when the number changes.
const CaptureMarker = memo(function CaptureMarker({lng, lat, pct, col, label}) {
    const children = useMemo(
        () => (
            <div className="pointer-events-none flex flex-col items-center gap-[3px]" aria-hidden="true">
                <div
                    className="flex items-center gap-1.5 px-1.5 py-[2px] bg-panel border rounded-sm text-[12px] leading-[1.5] whitespace-nowrap"
                    style={{borderColor: col, color: col}}
                >
                    <b className="font-mono tabular-nums font-semibold">{pct}%</b>
                    <span className="font-medium opacity-90">{label}</span>
                </div>
                <div className="w-[46px] h-[3px] bg-[rgba(255,255,255,0.16)] overflow-hidden">
                    <i className="block h-full" style={{width: `${pct}%`, background: col}} />
                </div>
            </div>
        ),
        [pct, col, label],
    );
    return (
        <Marker
            longitude={lng}
            latitude={lat}
            anchor="bottom"
            opacityWhenCovered="0"
            offset={CAPTURE_OFFSET}
            style={UNIT_LAYER}
        >
            {children}
        </Marker>
    );
});

// A unit that isn't moving skips re-rendering. Handlers come from the stable `events`
// object and look the unit up by id, so they never go stale.
const UnitMarker = memo(function UnitMarker({
    id,
    type,
    slot,
    lng,
    lat,
    air,
    alt,
    vis,
    heading,
    orbital,
    lift,
    selected,
    color,
    labelOf,
    nationName,
    events,
}) {
    const children = useMemo(() => {
        const size = air ? 26 : orbital ? 34 : 31;
        const bodyStyle = {transform: "scale(var(--db-unit-scale,1))"};
        if (air) {
            bodyStyle.opacity = vis; // engine drives fade-in on takeoff / out on landing
            bodyStyle.transform = `scale(calc(var(--db-unit-scale,1) * ${(0.7 + alt * 0.3).toFixed(3)}))`; // rises off the deck
        }
        const label = labelOf(type, slot);
        return (
            <div
                className={cn(
                    // GameView's right-click handler skips db-unit, so a unit always gets the
                    // unit menu, not the menu for a city under it.
                    "db-unit relative grid place-items-center cursor-pointer opacity-(--db-unit-opacity,1)",
                    selected && "scale-[1.25] transition-transform duration-[140ms] ease-out-db",
                )}
                title={label}
                aria-label={`${label}, ${nationName(slot)}`}
                onClick={(e) => events.click(id, e)}
                onContextMenu={(e) => events.menu(id, e)}
                onMouseEnter={(e) => events.enter(id, e)}
                onMouseMove={(e) => events.move(id, e)}
                onMouseLeave={() => events.leave(id)}
            >
                <span className={cn("relative block", orbital && "db-orbital")} style={bodyStyle}>
                    <UnitMark type={type} side={SIDE_OF_COLOR[color] || "peace"} size={size} />
                    {/* The plate stays upright so its icon can be read; the tick outside it shows the course. */}
                    {heading != null && plateOf(type) !== "structure" && (
                        <i className="db-course" style={{transform: `rotate(${heading}deg)`}} aria-hidden="true" />
                    )}
                </span>
                {selected && SELECTION_MARK}
            </div>
        );
    }, [id, type, slot, air, alt, vis, heading, orbital, selected, color, labelOf, nationName, events]);
    // Satellites float above their ground spot by orbitLift pixels, on the flat map and
    // the globe alike.
    const offset = useMemo(() => (orbital ? [0, -lift] : air ? [0, -alt * 30] : undefined), [orbital, lift, air, alt]);
    return (
        <Marker
            longitude={lng}
            latitude={lat}
            anchor="center"
            opacityWhenCovered="0"
            offset={offset}
            style={UNIT_LAYER}
        >
            {children}
        </Marker>
    );
});

// A fallout cloud. Intensity is rounded, so it re-renders only on visible changes.
const FalloutMarker = memo(function FalloutMarker({lng, lat, intensity}) {
    const children = useMemo(() => <FalloutCloud intensity={intensity} />, [intensity]);
    return (
        <Marker longitude={lng} latitude={lat} anchor="center" opacityWhenCovered="0">
            {children}
        </Marker>
    );
});

// One explosion. Its props never change, so it renders once.
const ExplosionMarker = memo(function ExplosionMarker({lng, lat, alt, kind, side, warhead, angle}) {
    const children = useMemo(
        () => (kind === "kill" ? <KillMark /> : <Explosion kind={kind} side={side} warhead={warhead} angle={angle} />),
        [kind, side, warhead, angle],
    );
    const offset = useMemo(() => [0, -alt * 70], [alt]);
    return (
        <Marker
            longitude={lng}
            latitude={lat}
            anchor="center"
            opacityWhenCovered="0"
            offset={offset}
            style={kind === "kill" ? UNIT_LAYER : BURST_LAYER}
        >
            {children}
        </Marker>
    );
});

export default function MapMarkers({
    selectedCity,
    w,
    mySlot,
    teamColor,
    visUnits,
    unitHeading,
    unitColor,
    labelOf,
    nationName,
    selUnit,
    onUnitClick,
    openUnitMenu,
    setHover,
    hoverPos,
    placing,
    moving,
    explosions,
}) {
    // One handler object, made once, reads current state from this ref so the memos hold.
    // The cursor position goes in a ref, not state, so moving the mouse doesn't re-render.
    const ctxRef = useRef(null);
    ctxRef.current = {w, onUnitClick, openUnitMenu, setHover, hoverPos, placing, moving};
    const unitEvents = useMemo(() => {
        const unitById = (id) => ctxRef.current.w.units.find((u) => u.id === id);
        const trackPos = (e) => {
            const p = ctxRef.current.hoverPos;
            if (p) {
                p.x = e.clientX;
                p.y = e.clientY;
            }
        };
        // Skipped while placing or moving a unit. Returning the same object skips the render.
        const hoverUnit = (take) => {
            const {placing, moving, setHover} = ctxRef.current;
            if (!placing && !moving) setHover(take);
        };
        return {
            click: (id, e) => {
                const u = unitById(id);
                if (u) ctxRef.current.onUnitClick(u, e);
            },
            menu: (id, e) => {
                const u = unitById(id);
                if (u) ctxRef.current.openUnitMenu(u, e);
            },
            enter: (id, e) => {
                trackPos(e);
                hoverUnit((h) => (h && h.kind === "unit" && h.id === id ? h : {kind: "unit", id}));
            },
            // Takes the hover only when it's empty, so the readout comes back after a camera
            // move without replacing a country or city readout.
            move: (id, e) => {
                trackPos(e);
                hoverUnit((h) => h || {kind: "unit", id});
            },
            leave: (id) => ctxRef.current.setHover((h) => (h && h.kind === "unit" && h.id === id ? null : h)),
        };
    }, []);
    return (
        <>
            {selectedCity && (
                <Marker longitude={selectedCity.lng} latitude={selectedCity.lat} anchor="center" opacityWhenCovered="0">
                    {SELECTED_CITY}
                </Marker>
            )}
            {/* A badge over each city being captured, in the attacker's color with its
                progress. */}
            {w.cities
                .filter((c) => c.alive && c.capture && c.capture.progress > 0.02)
                .map((c) => (
                    <CaptureMarker
                        key={`cap-${c.id}`}
                        lng={c.lng}
                        lat={c.lat}
                        pct={fmtPct(c.capture.progress)}
                        col={teamColor(c.capture.slot)}
                        label={c.capture.assault ? "Assault" : c.slot === mySlot ? "Losing" : "Capturing"}
                    />
                ))}
            {visUnits.map((u) => {
                const def = UNITS[u.type];
                const air = !!(def.airSpeed && u.baseId);
                if (air && (!u.phase || u.phase === "ground")) return null; // housed in the base — not on the map
                const heading = unitHeading(u);
                const orbital = !!def.orbital;
                return (
                    <UnitMarker
                        key={u.id}
                        id={u.id}
                        type={u.type}
                        slot={u.slot}
                        lng={u.lng}
                        lat={u.lat}
                        air={air}
                        alt={air ? quantize(u.alt || 0, 100) : 0}
                        vis={air ? quantize(u.vis ?? 1, 100) : 1}
                        heading={heading == null ? null : Math.round(heading / HEADING_STEP_DEG) * HEADING_STEP_DEG}
                        orbital={orbital}
                        lift={orbital ? Math.round((def.orbitLift || 1) * ORBIT_LIFT_PX) : 0}
                        selected={u.id === selUnit}
                        color={unitColor(u)}
                        labelOf={labelOf}
                        nationName={nationName}
                        events={unitEvents}
                    />
                );
            })}
            {(w.effects || [])
                .filter((fx) => fx.type === "fallout")
                .map((fx) => (
                    <FalloutMarker
                        key={fx.id}
                        lng={fx.lng}
                        lat={fx.lat}
                        intensity={quantize(falloutIntensity(fx.age), 100)}
                    />
                ))}
            {explosions.map((x) => (
                <ExplosionMarker
                    key={x.id}
                    lng={x.lng}
                    lat={x.lat}
                    alt={x.alt || 0}
                    kind={x.kind}
                    side={x.side}
                    warhead={x.warhead}
                    angle={x.angle}
                />
            ))}
        </>
    );
}
