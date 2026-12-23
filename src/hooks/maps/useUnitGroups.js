// Groups the units that would overlap on screen, and says what room every unit and badge takes, so place names can
// keep clear of them. Membership is worked out once per game second and per step of zoom; positions are live.
import {useEffect, useMemo, useRef, useState} from "react";
import {UNITS} from "../../models/worlds/World.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";
import {occludedByGlobe} from "../../utils/geo/GeodesicUtility.js";
import {unwrapLng} from "../../utils/geo/GeoUtility.js";
import {groupByScreen, partsBySide, stepAside, UNIT_ROOM_PX, unitScaleAt} from "../../utils/maps/UnitGroupUtility.js";

const NONE = {groups: [], grouped: new Set(), aside: new Map(), room: []};
// The selected unit is drawn larger, inside corner marks.
const SELECTED_ROOM = 1.5;

// Aircraft in the air pass over everything and are gone again, so they gather only with each other.
const flying = (u) => !!(UNITS[u.type].airSpeed && u.baseId);

const AIR_RISE_PX = 30;

export function useUnitGroups({mapRef, mapReady, units, selUnit, sideOf, liftOf, second}) {
    const [view, setView] = useState(0);
    useEffect(() => {
        const m = mapRef.current;
        if (!m) return undefined;
        let last = null;
        const onZoom = () => {
            const step = Math.round(m.getZoom() * 12);
            if (step === last) return;
            last = step;
            setView((v) => v + 1);
        };
        // On the globe a pan changes how far apart things look near the edge.
        const onSettle = () => setView((v) => v + 1);
        m.on("zoom", onZoom);
        m.on("moveend", onSettle);
        m.on("resize", onSettle);
        return () =>
            safeMap(m, (mm) => {
                mm.off("zoom", onZoom);
                mm.off("moveend", onSettle);
                mm.off("resize", onSettle);
            });
    }, [mapRef, mapReady]);

    const riseOf = (u) => (flying(u) ? (u.alt || 0) * AIR_RISE_PX : liftOf(u));
    const heldRef = useRef(new Map());
    const members = useMemo(
        () =>
            safeMap(
                mapRef.current,
                (m) => {
                    const ground = [];
                    const air = [];
                    for (const u of units) {
                        const up = flying(u);
                        if (up && (!u.phase || u.phase === "ground")) continue;
                        if (u.id === selUnit || occludedByGlobe(m, u.lng, u.lat)) continue;
                        const p = m.project([u.lng, u.lat]);
                        (up ? air : ground).push({
                            id: u.id,
                            side: sideOf(u),
                            x: p.x,
                            y: p.y - riseOf(u),
                            lng: u.lng,
                            lat: u.lat,
                        });
                    }
                    const plate = UNIT_ROOM_PX * unitScaleAt(m.getZoom());
                    const lists = [ground, air].flatMap((items) => groupByScreen(items, plate, heldRef.current));
                    const held = new Map();
                    lists.forEach((list) => list.forEach((it) => held.set(it.id, list[0].id)));
                    heldRef.current = held;
                    return lists.map((list) => list.map((it) => it.id));
                },
                [],
            ),
        // Units change in place, so the count and the clock stand in for them.
        [mapRef, mapReady, view, second, units.length, selUnit, sideOf, liftOf], // eslint-disable-line react-hooks/exhaustive-deps
    );

    const roomRef = useRef({sig: "", room: NONE.room});
    return safeMap(
        mapRef.current,
        (m) => {
            const live = new Map(units.map((u) => [u.id, u]));
            const scale = unitScaleAt(m.getZoom());
            const plate = UNIT_ROOM_PX * scale;
            const chosen = live.get(selUnit);
            const at = chosen && m.project([chosen.lng, chosen.lat]);
            const aside = (lng, lat, lift, width) => {
                if (!at) return 0;
                const p = m.project([lng, lat]);
                return stepAside(
                    p.x - at.x,
                    p.y - lift - (at.y - riseOf(chosen)),
                    width,
                    plate,
                    UNIT_ROOM_PX * scale * SELECTED_ROOM,
                );
            };
            const groups = [];
            const grouped = new Set();
            const stepped = new Map();
            const room = [];
            for (const ids of members) {
                const list = ids.map((id) => live.get(id)).filter(Boolean);
                if (list.length < 2) continue;
                let lng = 0;
                let lat = 0;
                let lift = 0;
                for (const u of list) {
                    grouped.add(u.id);
                    lng += unwrapLng(u.lng, list[0].lng) / list.length;
                    lat += u.lat / list.length;
                    lift += riseOf(u) / list.length;
                }
                const parts = partsBySide(list, sideOf);
                const width = parts.length * plate;
                const dx = aside(lng, lat, lift, width);
                groups.push({key: ids[0], lng, lat, lift: Math.round(lift), dx, parts});
                if (!flying(list[0])) room.push({lng, lat, dx, dy: -lift, w: width, h: plate});
            }
            for (const u of units) {
                if (grouped.has(u.id) || flying(u)) continue;
                const size = u.id === selUnit ? plate * SELECTED_ROOM : plate;
                const dx = u.id === selUnit ? 0 : aside(u.lng, u.lat, liftOf(u), plate);
                if (dx) stepped.set(u.id, dx);
                room.push({lng: u.lng, lat: u.lat, dx, dy: -liftOf(u), w: size, h: size});
            }
            // The same list is handed back until something in it moves enough to see, so names aren't set again for it.
            const sig = room
                .map((r) => `${r.lng.toFixed(1)},${r.lat.toFixed(1)},${r.w | 0},${r.dx | 0},${r.dy | 0}`)
                .join();
            if (sig !== roomRef.current.sig) roomRef.current = {sig, room};
            return {groups, grouped, aside: stepped, room: roomRef.current.room};
        },
        NONE,
    );
}
