// GameView re-renders this about 30 times a second. Each marker is a memo component with
// stable props, so a marker that hasn't changed costs almost nothing.
import {memo, useMemo, useRef} from "react";
import {Marker, useMap} from "react-map-gl/maplibre";
import {useUnitCrowds} from "../../../../hooks/maps/useUnitCrowds.js";
import {GROUP_ZOOM} from "../../../../utils/maps/UnitCrowdUtility.js";
import UnitToken from "../../../../components/icons/UnitToken.jsx";
import Explosion from "../../../../components/maps/Explosion.jsx";
import KillMark from "../../../../components/maps/KillMark.jsx";
import FalloutCloud from "../../../../components/maps/FalloutCloud.jsx";
import {clamp01} from "../../../../utils/math/MathUtility.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {falloutIntensity, UNIT_ICON, UNITS} from "../../../../models/worlds/World.js";
import {fmtPct} from "../../../../utils/formatting/FormatUtility.js";

// Pixels a satellite rises per unit of def.orbitLift, so it looks in orbit, not on the map.
const ORBIT_LIFT_PX = 34;

// Icons turn in steps of this many degrees, smoothed by CSS, so a turning unit re-renders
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

// Capture badge. Progress is a whole percent, so it re-renders only when the number changes.
const CaptureMarker = memo(function CaptureMarker({lng, lat, pct, col, label}) {
    const children = useMemo(
        () => (
            <div className="pointer-events-none flex flex-col items-center gap-[3px]" aria-hidden="true">
                <div
                    className="flex items-center gap-1.5 px-2 py-[2px] bg-panel border-2 rounded text-[13px] text-text leading-[1.4] whitespace-nowrap"
                    style={{borderColor: col}}
                >
                    <b className="font-mono tabular-nums font-semibold">{pct}%</b>
                    <span className="font-medium text-dim">{label}</span>
                </div>
                <div className="w-[60px] h-[6px] bg-sunk border border-panel overflow-hidden">
                    <i className="block h-full" style={{width: `${pct}%`, background: col}} />
                </div>
            </div>
        ),
        [pct, col, label],
    );
    return (
        <Marker longitude={lng} latitude={lat} anchor="bottom" opacityWhenCovered="0" offset={CAPTURE_OFFSET}>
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
    health,
    count,
    shiftX,
    shiftY,
    labelOf,
    nationName,
    events,
}) {
    const children = useMemo(() => {
        // The engine drives an aircraft's fade on takeoff and landing; it also grows as it climbs.
        const style = air ? {opacity: vis, transform: `scale(${(0.7 + alt * 0.3).toFixed(3)})`} : undefined;
        const label = count > 1 ? `${count} units` : labelOf(type, slot);
        return (
            <div
                className={cn(
                    // GameView's right-click handler skips db-unit, so a unit always gets the
                    // unit menu, not the menu for a city under it.
                    "db-unit relative grid place-items-center cursor-pointer",
                    selected ? "[scale:max(var(--db-unit-scale,1),0.8)]" : "[scale:var(--db-unit-scale,1)]",
                )}
                title={label}
                aria-label={`${label}, ${nationName(slot)}`}
                onClick={(e) => events.click(id, e)}
                onContextMenu={(e) => events.menu(id, e)}
                onMouseEnter={(e) => events.enter(id, e)}
                onMouseMove={(e) => events.move(id, e)}
                onMouseLeave={() => events.leave(id)}
            >
                <span className={cn("inline-flex", orbital && "db-orbital")} style={style}>
                    <UnitToken
                        name={UNIT_ICON[type]}
                        color={color}
                        size={air ? 28 : 36}
                        health={health}
                        rotate={heading}
                    />
                    {count > 1 && <b className="db-token-count">{count}</b>}
                </span>
                {selected && SELECTION_MARK}
            </div>
        );
    }, [id, type, slot, air, alt, vis, heading, orbital, selected, color, health, count, labelOf, nationName, events]);
    // Satellites float above their ground spot by orbitLift pixels, on the flat map and
    // the globe alike.
    const offset = useMemo(
        () => (orbital ? [0, -lift] : air ? [0, -alt * 30] : [shiftX, shiftY]),
        [orbital, lift, air, alt, shiftX, shiftY],
    );
    return (
        <Marker longitude={lng} latitude={lat} anchor="center" opacityWhenCovered="0" offset={offset}>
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
const ExplosionMarker = memo(function ExplosionMarker({lng, lat, alt, kind, aim}) {
    const children = useMemo(() => (kind === "kill" ? <KillMark /> : <Explosion kind={kind} aim={aim} />), [kind, aim]);
    const offset = useMemo(() => [0, -alt * 70], [alt]);
    return (
        <Marker longitude={lng} latitude={lat} anchor="center" opacityWhenCovered="0" offset={offset}>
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
    aiming,
    explosions,
}) {
    const {current} = useMap();
    const map = current?.getMap?.();
    const standing = useMemo(
        () => visUnits.filter((u) => !UNITS[u.type].orbital && !(UNITS[u.type].airSpeed && u.baseId)),
        [visUnits],
    );
    const {groups, hidden, shifts} = useUnitCrowds({map, units: standing, held: selUnit, cities: w.cities});
    // One handler object, made once, reads current state from this ref so the memos hold.
    // The cursor position goes in a ref, not state, so moving the mouse doesn't re-render.
    const ctxRef = useRef(null);
    ctxRef.current = {w, onUnitClick, openUnitMenu, setHover, hoverPos, placing, moving, aiming, groups, map};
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
                const {groups, aiming, placing, moving, map} = ctxRef.current;
                const group = groups.get(id);
                // A group opens up under the camera, unless the click is picking a target.
                if (group && !aiming && !placing && !moving) {
                    e.stopPropagation();
                    const mean = (key) => group.reduce((sum, u) => sum + u[key], 0) / group.length;
                    map.flyTo({center: [mean("lng"), mean("lat")], zoom: GROUP_ZOOM + 0.2, duration: 700});
                    return;
                }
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
                if (hidden.has(u.id)) return null;
                const group = groups.get(u.id);
                const shift = shifts.get(u.id);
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
                        health={quantize(
                            group
                                ? group.reduce((sum, m) => sum + clamp01(m.hp / (UNITS[m.type].hp || 1)), 0) /
                                      group.length
                                : clamp01(u.hp / (def.hp || 1)),
                            16,
                        )}
                        count={group ? group.length : 1}
                        shiftX={shift ? shift[0] : 0}
                        shiftY={shift ? shift[1] : 0}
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
                <ExplosionMarker key={x.id} lng={x.lng} lat={x.lat} alt={x.alt || 0} kind={x.kind} aim={x.aim} />
            ))}
        </>
    );
}
