import {useEffect, useLayoutEffect, useMemo, useRef} from "react";
import {WARHEADS} from "../../models/worlds/World.js";
import {unwrapLng} from "../../utils/geo/GeoUtility.js";
import {clamp} from "../../utils/math/MathUtility.js";
import {beamGeom, intGeom, projGeom, trackFor} from "../../utils/maps/SkyGeometryUtility.js";
import {drawBeam, drawTracer, drawTrail, INT_TRAIL} from "../../utils/maps/SkyPaintUtility.js";

// Draws missiles, interceptors and their trails on screen, lifted into an arc. React only adds and removes
// sprites; update() moves them on every map frame so they stay locked to the map while panning.

// Skip the React-side update if the map painted within this many ms. It sits above the ocean shimmer's
// ~36ms repaint and below two sim ticks (~66ms), so updates take over quickly if painting stops.
const PAINT_FRESH_MS = 40;
// Above this many trails the wide smoke is skipped, which halves the drawing work in big attacks.
const VAPOR_LOD_TRAILS = 140;
// Above this many trails each one is drawn at one width instead of three tapered bands (see drawTrail
// in SkyPaintUtility.js).
const TAPER_LOD_TRAILS = 90;
// The bright core fades in three steps, nose to tail.
const CORE_BAND_A = [0.9, 0.55, 0.22];
// The smoke also fades in three steps, so the change in width and brightness happen at the same spot and
// no edge shows.
const VAPOR_BAND_A = [0.22, 0.15, 0.09];
const INT_VAPOR_BAND_A = [0.2, 0.13, 0.08];
const INT_CORE_BAND_A = [0.95, 0.6, 0.3];
// Missiles are colored by owner: the player's white over grey, an ally's blue, anyone else's red, and all
// interceptors pale blue. Plain hex because these are canvas colors written every frame.
const OWN_FLAME = "#ffffff";
const OWN_TRAIL = "#9a9a9a";
const ALLY_FLAME = "#5fa8ff";
const ALLY_TRAIL = "#8fa4c0";
const HOSTILE_FLAME = "#e0574f";
const HOSTILE_TRAIL = "#b8635d";
const INT_TRAIL_W = 1.6;
// Batteries with their own look: THAAD's bigger dart, the C-RAM's gun tracer, and the laser's beam
// (no sprite). All others use the default dart.
const INT_VARIANT = {thaad: "thaad", cram: "cram", laser: "laser"};
const intVariant = (t) => INT_VARIANT[t] || "";

// Moves a sprite with transform only (left/top would force a layout every frame), and only writes the style
// when it changed.
function place(el, head, deg, extra) {
    if (!el) return;
    if (!head) {
        if (el._skyShown !== false) {
            el._skyShown = false;
            el.style.display = "none";
        }
        return;
    }
    if (el._skyShown !== true) {
        el._skyShown = true;
        el.style.display = "";
    }
    const t = `translate(${head[0]}px,${head[1]}px) translate(-50%,-50%) rotate(${deg}deg)${extra}`;
    if (el._skyT !== t) {
        el._skyT = t;
        el.style.transform = t;
    }
}

// One frame: places every sprite and redraws every trail, without React, at the map's frame rate.
function update(map, data, canvas, els, tracks) {
    if (!map || !data || !canvas) return;
    const {projectiles, interceptors, aircraft, mySlot, relation} = data;
    // Read the container size BEFORE any style writes: reading clientWidth after
    // writing sprite styles forced a synchronous reflow inside every frame.
    const c = map.getContainer();
    const w = c.clientWidth,
        hgt = c.clientHeight,
        dpr = window.devicePixelRatio || 1;
    // Anchor longitude unwrapping to the camera's world copy (see projGeom).
    const refLng = map.getCenter().lng;
    const project = (lng, lat) => {
        // map.project() throws on a bad coordinate, which here would crash the whole match view. Clean it
        // so a bad point only misplaces one sprite for a frame.
        const sLat = clamp(lat, -90, 90) || 0;
        const sLng = Number.isFinite(lng) ? lng : 0;
        const p = map.project([sLng, sLat]);
        return [p.x, p.y];
    };
    // Only the globe can hide points behind it, so the flat map skips this check.
    const t = map.transform;
    const canOcclude = !!t && typeof t.isLocationOccluded === "function";
    const occluded = canOcclude
        ? (lng, lat) => {
              try {
                  return t.isLocationOccluded({lng, lat});
              } catch {
                  return false;
              }
          }
        : () => false;

    const trails = [];
    for (const p of projectiles) {
        const wh = WARHEADS[p.warhead] || WARHEADS.standard;
        const side = sideOf(p.slot, mySlot, relation);
        // Ground track is immutable per projectile id in solo play; trackFor
        // revalidates the geometry for the online prediction/snapshot case.
        const track = trackFor(tracks, p);
        const {pts, head, deg} = projGeom(p, track, project, occluded, refLng);
        // Weapons fired from aircraft get thinner trails: thinnest for air-to-air missiles, a bit wider for bombs.
        const muniWidth = p.muni === "a2a" ? 1.5 : p.muni === "bomb" ? 2 : null;
        trails.push({
            pts,
            // The player's missiles use their warhead's colors; allies' are blue and everyone else's red.
            core: side === "own" ? (wh.flame ?? OWN_FLAME) : side === "ally" ? ALLY_FLAME : HOSTILE_FLAME,
            smoke: side === "own" ? (wh.trail ?? OWN_TRAIL) : side === "ally" ? ALLY_TRAIL : HOSTILE_TRAIL,
            width: muniWidth ?? (p.sub ? 1.3 : wh.trailW || 2.4),
            coreAlpha: CORE_BAND_A,
            vaporAlpha: VAPOR_BAND_A,
        });
        place(els.get("p" + p.id), head, deg, p.sub ? " scale(0.6)" : p.muni ? " scale(0.8)" : "");
    }
    // Evict tracks for projectiles that no longer exist. Sized checks keep this
    // O(1) until the cache actually outgrows the live set.
    if (tracks.size > projectiles.length * 2 + 64) {
        const live = new Set();
        for (const p of projectiles) live.add(p.id);
        for (const id of tracks.keys()) if (!live.has(id)) tracks.delete(id);
    }
    for (const a of aircraft || []) {
        const pts = [];
        // Keep the trail continuous across the dateline, or it would draw a streak across the whole screen.
        let prev = refLng;
        for (const [lng0, lat, al] of [...(a.trail || []), [a.lng, a.lat, a.alt || 0]]) {
            const lng = unwrapLng(lng0, prev);
            prev = lng;
            if (occluded(lng, lat)) {
                pts.push(null);
                continue;
            }
            const [x, y] = project(lng, lat);
            pts.push([x, y - (al || 0) * 30]);
        }
        if (pts.length > 1)
            trails.push({
                pts,
                core: OWN_FLAME,
                smoke: OWN_TRAIL,
                width: 1,
                coreAlpha: INT_CORE_BAND_A,
                vaporAlpha: INT_VAPOR_BAND_A,
            });
    }
    const beams = [],
        tracers = [];
    for (const it of interceptors) {
        const variant = intVariant(it.srcType);
        if (variant === "laser") {
            const seg = beamGeom(it, project, occluded, refLng);
            if (seg) beams.push(seg);
            continue; // the beam is the whole visual — no dart, no contrail
        }
        const {pts, head, deg} = intGeom(it, project, occluded, refLng);
        if (variant === "cram") tracers.push(pts);
        else {
            // All pale blue, so it stands apart from the missile trails it flies into.
            trails.push({
                pts,
                core: INT_TRAIL,
                smoke: INT_TRAIL,
                width: INT_TRAIL_W,
                coreAlpha: INT_CORE_BAND_A,
                vaporAlpha: INT_VAPOR_BAND_A,
            });
        }
        place(els.get("i" + it.id), head, deg, "");
    }

    const pw = Math.round(w * dpr),
        ph = Math.round(hgt * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
        canvas.style.width = w + "px";
        canvas.style.height = hgt + "px";
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); // draw in CSS px; widths in CSS px
    // Join and cap are the same for every plume, so they are set once a frame
    // rather than once a band.
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const vapor = trails.length <= VAPOR_LOD_TRAILS;
    const taper = trails.length <= TAPER_LOD_TRAILS;
    for (const tr of trails)
        drawTrail(ctx, tr.pts, tr.core, tr.smoke, tr.width, w, hgt, vapor, taper, tr.coreAlpha, tr.vaporAlpha);
    ctx.globalAlpha = 1; // the beams and tracers below carry their own alpha
    const now = performance.now();
    for (const pts of tracers) drawTracer(ctx, pts, now);
    for (const b of beams) drawBeam(ctx, b.a, b.b, now); // beams sit on top of the plumes
}

// Whose missile this is, for its color. With no player (the menu and landing page) everything is "own";
// with no relations, everyone else counts as hostile.
function sideOf(slot, mySlot, relation) {
    if (mySlot == null || slot === mySlot) return "own";
    return relation?.(slot) === "ally" ? "ally" : "hostile";
}

export default function SkyLayer({map, projectiles, interceptors, aircraft, mySlot = null, relation = null}) {
    const canvasRef = useRef(null);
    const elsRef = useRef(new Map()); // sprite id -> wrapper <div>
    const dataRef = useRef(null); // latest committed projectiles/interceptors/aircraft
    const tracksRef = useRef(new Map()); // projectile id -> cached ground-track polyline
    const lastPaintRef = useRef(0); // when a map-render-driven update last ran

    // One ref callback per sprite id, kept between renders so React doesn't detach and reattach the node.
    const refFor = useRef(new Map());
    const setRef = (id) => {
        let cb = refFor.current.get(id);
        if (!cb) {
            cb = (el) => {
                if (el) elsRef.current.set(id, el);
                else {
                    // Ids are never reused, so drop the callback too, or a long match keeps one per missile.
                    elsRef.current.delete(id);
                    refFor.current.delete(id);
                }
            };
            refFor.current.set(id, cb);
        }
        return cb;
    };

    // The sprites, rebuilt only when the set of missiles or their kinds change, not when they move.
    // update() sets positions.
    const sig =
        projectiles
            .map(
                (p) =>
                    `p${p.id}:${WARHEADS[p.warhead] ? p.warhead : "standard"}:${p.sub ? 1 : 0}:${p.muni || ""}:${sideOf(
                        p.slot,
                        mySlot,
                        relation,
                    )}`,
            )
            .join("|") +
        "#" +
        interceptors.map((it) => `i${it.id}:${intVariant(it.srcType)}`).join("|");
    const heads = useMemo(() => {
        const nodes = [];
        for (const p of projectiles) {
            const warhead = WARHEADS[p.warhead] ? p.warhead : "standard";
            const side = sideOf(p.slot, mySlot, relation);
            nodes.push(
                <div
                    key={"p" + p.id}
                    ref={setRef("p" + p.id)}
                    className={`absolute left-0 top-0 pointer-events-none z-3 will-change-transform ${p.sub ? "sub" : ""}`}
                    style={{
                        ["--flame"]:
                            side === "own"
                                ? (WARHEADS[warhead] || WARHEADS.standard).flame
                                : side === "ally"
                                  ? ALLY_FLAME
                                  : HOSTILE_FLAME,
                    }}
                >
                    <div className={`db-missile ${warhead}${p.muni ? " db-muni-" + p.muni : ""}`}>
                        <span className="db-missile-glow" />
                        <span className="db-missile-body" />
                        <span className="db-missile-flame" />
                    </div>
                </div>,
            );
        }
        for (const it of interceptors) {
            const variant = intVariant(it.srcType);
            if (variant === "laser") continue; // the beam is canvas-drawn — no dart sprite
            nodes.push(
                <div
                    key={"i" + it.id}
                    ref={setRef("i" + it.id)}
                    className="absolute left-0 top-0 pointer-events-none z-3 will-change-transform"
                >
                    <div className={`db-interceptor ${variant}`}>
                        <span className="db-int-glow" />
                        <span className="db-int-body" />
                        <span className="db-int-flame" />
                        {variant === "thaad" && <span className="db-int-spark" />}
                    </div>
                </div>,
            );
        }
        return nodes;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sig]);

    // Frame-lock the imperative update to the map's own paint loop.
    useEffect(() => {
        if (!map) return;
        const h = () => {
            lastPaintRef.current = performance.now();
            update(map, dataRef.current, canvasRef.current, elsRef.current, tracksRef.current);
        };
        map.on("render", h);
        return () => {
            try {
                map.off("render", h);
            } catch {
                /* map gone */
            }
        };
    }, [map]);

    // Also update after each render, for when the sim moves missiles while the map is still. Skipped if the
    // map just painted, so the work isn't done twice while the camera moves.
    useLayoutEffect(() => {
        dataRef.current = {projectiles, interceptors, aircraft, mySlot, relation};
        if (performance.now() - lastPaintRef.current > PAINT_FRESH_MS) {
            update(map, dataRef.current, canvasRef.current, elsRef.current, tracksRef.current);
        }
    });

    if (!map) return null;
    return (
        <>
            <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-2" />
            {heads}
        </>
    );
}
