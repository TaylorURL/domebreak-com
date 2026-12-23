// GameView re-renders this about 30 times a second. Each marker is a memo component with
// stable props, so a marker that hasn't changed costs almost nothing.
import {memo, useMemo, useRef} from "react";
import {Marker, useMap} from "react-map-gl/maplibre";
import UnitMark from "../../../../components/maps/UnitMark.jsx";
import KillMark from "../../../../components/maps/KillMark.jsx";
import FalloutCloud from "../../../../components/maps/FalloutCloud.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {groupUnits} from "../../../../utils/maps/UnitGroupUtility.js";
import {hudBoxes} from "../../../../services/hud/HUDBoxService.js";
import {markScaleAt} from "../../../../utils/maps/MarkScaleUtility.js";
import {useMapStep} from "../../../../hooks/maps/useMapStep.js";
import {PLATE_PX} from "../../../../services/maps/EffectSpriteService.js";
import {falloutIntensity, UNIT_ICON, UNITS} from "../../../../models/worlds/World.js";
import {fmtPct} from "../../../../utils/formatting/FormatUtility.js";

// Pixels a satellite rises per unit of def.orbitLift, so it looks in orbit, not on the map.
const ORBIT_LIFT_PX = 34;

// Icons turn in steps of this many degrees, smoothed by CSS, so a turning unit re-renders
// a few times instead of every frame.
const HEADING_STEP_DEG = 2;

// Below this zoom a badge is too small to carry a readable count.
const COUNT_ZOOM = 2.8;
// Screen pixels one degree covers at zoom 0.
const DEG_PX = 512 / 360;

const SIDE_OF = {war: "hostile", ally: "ally"};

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
                    className="flex items-center gap-1.5 px-1.5 py-[2px] bg-panel-solid rounded-sm border text-[12px] leading-[1.5] whitespace-nowrap"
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
    side,
    count,
    dx,
    dy,
    labelOf,
    nationName,
    events,
}) {
    const children = useMemo(() => {
        const iconStyle = {};
        if (air) {
            iconStyle.opacity = vis; // engine drives fade-in on takeoff / out on landing
            iconStyle.transform = `rotate(${heading ?? 0}deg) scale(${(0.7 + alt * 0.3).toFixed(3)})`; // rises off the deck
        }
        const label = labelOf(type, slot);
        return (
            <div
                className={cn(
                    // GameView's right-click handler skips db-unit, so a unit always gets the
                    // unit menu, not the menu for a city under it.
                    "db-unit relative grid place-items-center cursor-pointer opacity-(--db-unit-opacity,1)",
                    selected && "scale-[1.25] z-1 transition-transform duration-[140ms] ease-out-db",
                )}
                title={count > 1 ? `${label} and ${count - 1} more` : label}
                aria-label={`${label}, ${nationName(slot)}${count > 1 ? `, and ${count - 1} more here` : ""}`}
                onClick={(e) => events.click(id, e)}
                onContextMenu={(e) => events.menu(id, e)}
                onMouseEnter={(e) => events.enter(id, e)}
                onMouseMove={(e) => events.move(id, e)}
                onMouseLeave={() => events.leave(id)}
            >
                <UnitMark
                    name={UNIT_ICON[type]}
                    side={side}
                    air={air}
                    orbital={orbital}
                    color={color}
                    turn={heading}
                    style={air ? iconStyle : undefined}
                />
                {count > 1 && (
                    <span className={cn("db-mark-count", side)} aria-hidden="true">
                        {count}
                    </span>
                )}
                {/* Outside the rotating icon, so the box stays square to the screen whatever
                    way the unit faces. */}
                {selected && SELECTION_MARK}
            </div>
        );
    }, [id, type, slot, air, alt, vis, heading, orbital, selected, color, side, count, labelOf, nationName, events]);
    // Satellites float above their ground spot by orbitLift pixels, on the flat map and
    // the globe alike.
    const offset = useMemo(() => [dx, dy - (orbital ? lift : air ? alt * 30 : 0)], [dx, dy, orbital, lift, air, alt]);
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

// The mark over a destroyed target. Its props never change, so it renders once. SkyLayer paints the burst itself.
const KillMarker = memo(function KillMarker({lng, lat, alt}) {
    const children = useMemo(() => <KillMark />, []);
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
    relation,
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
    globe,
}) {
    // One handler object, made once, reads current state from this ref so the memos hold.
    // The cursor position goes in a ref, not state, so moving the mouse doesn't re-render.
    const ctxRef = useRef(null);
    const map = useMap().current;
    // A capture badge is left out while a HUD box covers part of it.
    const uncovered = (c) => {
        const p = map?.project([c.lng, c.lat]);
        return (
            !p ||
            !hudBoxes().some(
                (b) => p.x + 58 > b.left && p.x - 58 < b.left + b.w && p.y > b.top && p.y - 44 < b.top + b.h,
            )
        );
    };
    const {zoom, lat} = useMapStep();
    const {badges, groups} = useMemo(() => {
        // On the globe a degree covers the same distance everywhere; on the flat map it grows toward the poles.
        const span = DEG_PX * 2 ** zoom;
        const pxPerDeg = (at) => span / Math.max(0.2, Math.cos(((globe ? lat : at) * Math.PI) / 180));
        const free = [],
            standing = [];
        for (const u of visUnits) (UNITS[u.type].airSpeed || UNITS[u.type].orbital ? free : standing).push(u);
        const badges = groupUnits(standing, {
            pxPerDeg,
            badge: PLATE_PX * markScaleAt(zoom).unit,
            sideOf: (u) => u.slot,
            selectedId: selUnit,
        });
        return {
            badges: [...badges, ...free.map((unit) => ({unit, members: [unit], dx: 0, dy: 0}))],
            groups: new Map(badges.map((b) => [b.unit.id, b.members])),
        };
    }, [visUnits, zoom, lat, globe, selUnit]);
    ctxRef.current = {w, onUnitClick, openUnitMenu, setHover, hoverPos, placing, moving, selUnit, groups};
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
                const {selUnit, groups, onUnitClick} = ctxRef.current;
                // Clicking a shared badge again steps to the next unit in it.
                const members = groups.get(id) || [];
                const ids = members.map((m) => m.id).sort();
                const u = unitById(id === selUnit && ids.length > 1 ? ids[(ids.indexOf(id) + 1) % ids.length] : id);
                if (u) onUnitClick(u, e);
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
                .filter((c) => c.alive && c.capture && c.capture.progress > 0.02 && uncovered(c))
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
            {badges.map(({unit: u, members, dx, dy}) => {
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
                        count={zoom >= COUNT_ZOOM ? members.length : 1}
                        dx={dx}
                        dy={dy}
                        side={u.slot === mySlot ? "own" : SIDE_OF[relation(u.slot)] || "neutral"}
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
            {explosions
                .filter((x) => x.kind === "kill")
                .map((x) => (
                    <KillMarker key={x.id} lng={x.lng} lat={x.lat} alt={x.alt || 0} />
                ))}
        </>
    );
}
