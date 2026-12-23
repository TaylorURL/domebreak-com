import {useEffect, useLayoutEffect, useRef} from "react";
import {trackPoint, WARHEADS} from "../../models/worlds/World.js";
import {EXPLOSION_LIFE_MS} from "../../constants/maps/EffectConstants.js";
import {burstLayers, calmMotion, drawBurst} from "../../services/maps/BurstService.js";
import {glowSprite} from "../../services/maps/EffectSpriteService.js";
import {screenHeadingDeg, unwrapLng} from "../../utils/geo/GeoUtility.js";
import {clamp, clamp01} from "../../utils/math/MathUtility.js";

// Draws missiles, interceptors and their trails on one canvas, lifted into an arc. update() redraws it on every
// map frame, without React, so they stay locked to the map while panning.

// A missile's path never changes after launch, so it is worked out once and cached (doing it every frame
// caused the lag in big attacks).

// How high (px) each launcher's arc rises on screen. Orbital strikes come from orbit, so theirs is highest.
const ALT = {silo: 92, launcher: 48, hypersonicbty: 26, orbitalstrike: 140, "sub-ssbn": 88, "sub-ssn": 60};
const SAMPLES = 26;
const SUB_SAMPLES = 9; // MIRV sub-warheads dive short lanes — fewer points
const INT_SAMPLES = 10; // interceptor trails are short — fewer points
// Segments in a cached path. At 32 the error stays under a pixel at any zoom.
const TRACK_N = 32;
// Skip the React-side update if the map painted within this many ms, so a moving camera doesn't draw twice.
const PAINT_FRESH_MS = 40;
// The same while a burst plays, which has to look smooth with the map still.
const BURST_FRESH_MS = 12;
// Above this many trails the wide glow is skipped, which halves the drawing work in big attacks.
const GLOW_LOD_TRAILS = 160;
// The canvas is drawn at most this sharp. Trails are soft, so a denser one costs fill and shows nothing.
const MAX_DPR = 1.5;
// Missiles are colored by owner: the player's white, an ally's blue, anyone else's red, and all interceptors
// pale blue. `trail` tints the glow and tail, so a white missile still reads as cool light.
const OWN = {head: "#ffffff", core: [255, 255, 255], trail: [186, 208, 255]};
const ALLY = {head: "#5fa8ff", core: [190, 220, 255], trail: [95, 168, 255]};
const HOSTILE = {head: "#ff5a50", core: [255, 176, 170], trail: [224, 87, 79]};
const INTERCEPTOR = {head: "#9ecbff", core: [214, 234, 255], trail: [110, 180, 255]};
const TINTS = {own: OWN, ally: ALLY, hostile: HOSTILE};
const INT_TRAIL = "#9ecbff";
// Batteries with their own look: THAAD's bigger dart, the C-RAM's gun tracer, and the laser's beam
// (no dart). All others use the default dart.
const INT_VARIANT = {thaad: "thaad", cram: "cram", laser: "laser"};
const intVariant = (t) => INT_VARIANT[t] || "";
// Directed-energy beam: a white-hot core inside a pale-blue bolt, the same ink
// the darts fly in.
const BEAM_CORE = "#ffffff";
const BEAM_GLOW = "#9ecbff";

// #rgb / #rrggbb -> "rgba(r,g,b,a)". Trail colors in the warhead registry are
// all 6-digit hex; the 3-digit branch is just belt-and-suspenders.
function rgba(hex, a) {
    let h = hex.replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// A missile's whole path as TRACK_N+1 points, kept continuous across the dateline. Online, a snapshot
// can reuse an id for a different missile, so trackFor rebuilds the path when its endpoints change.
function buildTrack(p) {
    const arr = new Float64Array((TRACK_N + 1) * 2);
    let prev = null;
    for (let i = 0; i <= TRACK_N; i++) {
        const g = trackPoint(p, i / TRACK_N);
        const lng = prev == null ? g[0] : unwrapLng(g[0], prev);
        prev = lng;
        arr[i * 2] = lng;
        arr[i * 2 + 1] = g[1];
    }
    return {fromLng: p.fromLng, fromLat: p.fromLat, toLng: p.toLng, toLat: p.toLat, spreadKm: p.spreadKm || 0, arr};
}

function trackFor(tracks, p) {
    let t = tracks.get(p.id);
    if (
        !t ||
        t.fromLng !== p.fromLng ||
        t.fromLat !== p.fromLat ||
        t.toLng !== p.toLng ||
        t.toLat !== p.toLat ||
        t.spreadKm !== (p.spreadKm || 0)
    ) {
        tracks.set(p.id, (t = buildTrack(p)));
    }
    return t.arr;
}

// Ground point at flight fraction f from a cached track: linear interpolation
// between the two neighbouring samples.
function sampleTrack(track, f) {
    const t = clamp01(f) * TRACK_N;
    const i = Math.min(TRACK_N - 1, Math.floor(t));
    const r = t - i;
    const j = i * 2;
    return [track[j] + (track[j + 2] - track[j]) * r, track[j + 1] + (track[j + 3] - track[j + 1]) * r];
}

// One closed shape around a run of points, `width` wide at the nose and pointed at the tail. `from` and `to`
// are where the run starts and ends along the whole trail, 0 at the tail.
function taper(ctx, run, width, from, to) {
    const n = run.length - 1;
    const left = [],
        right = [];
    for (let i = 0; i <= n; i++) {
        const a = run[Math.max(0, i - 1)],
            b = run[Math.min(n, i + 1)];
        const dx = b[0] - a[0],
            dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        const w = (width / 2) * Math.pow(from + ((to - from) * i) / n, 0.75);
        left.push(run[i][0] - (dy / len) * w, run[i][1] + (dx / len) * w);
        right.push(run[i][0] + (dy / len) * w, run[i][1] - (dx / len) * w);
    }
    ctx.beginPath();
    ctx.moveTo(left[0], left[1]);
    for (let i = 2; i < left.length; i += 2) ctx.lineTo(left[i], left[i + 1]);
    for (let i = right.length - 2; i >= 0; i -= 2) ctx.lineTo(right[i], right[i + 1]);
    ctx.closePath();
}

// Draws one trail from tail to nose (null marks a gap behind the globe): a soft colored glow, then a bright
// core, both narrowing and fading to nothing at the launch point. Parts off screen aren't drawn.
function drawTrail(ctx, pts, tint, width, cw, ch, glow, strength = 1) {
    const last = pts.length - 1;
    if (last < 1) return;
    const flush = (start, end) => {
        if (end - start < 1) return;
        const run = pts.slice(start, end + 1);
        let x0 = Infinity,
            x1 = -Infinity,
            y0 = Infinity,
            y1 = -Infinity;
        for (const [x, y] of run) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
        }
        if (x1 < -40 || y1 < -40 || x0 > cw + 40 || y0 > ch + 40) return;
        const from = start / last,
            to = end / last;
        const a = run[0],
            b = run[run.length - 1];
        const shade = (rgb, alpha) => {
            const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
            const at = (f) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${(alpha * strength * Math.pow(f, 1.5)).toFixed(3)})`;
            g.addColorStop(0, at(from));
            g.addColorStop(0.5, at((from + to) / 2));
            g.addColorStop(1, at(to));
            return g;
        };
        if (glow) {
            taper(ctx, run, width * 5, from, to);
            ctx.fillStyle = shade(tint.trail, 0.26);
            ctx.fill();
        }
        taper(ctx, run, width * 2, from, to);
        ctx.fillStyle = shade(tint.trail, 0.75);
        ctx.fill();
        taper(ctx, run, width * 0.9, from, to);
        ctx.fillStyle = shade(tint.core, 1);
        ctx.fill();
    };
    let start = -1;
    for (let i = 0; i <= last; i++) {
        if (pts[i]) {
            if (start < 0) start = i;
        } else if (start >= 0) {
            flush(start, i - 1);
            start = -1;
        }
    }
    if (start >= 0) flush(start, last);
}

// A missile's nose: a point of light with a short bright dart in it, aimed the way it flies.
function drawHead(ctx, head, deg, tint, size, dart) {
    const s = size * 2;
    ctx.drawImage(glowSprite(tint.head), head[0] - size, head[1] - size, s, s);
    if (!dart) return;
    const a = (deg * Math.PI) / 180;
    const sx = Math.sin(a),
        sy = -Math.cos(a);
    const long = size * 0.42,
        half = size * 0.1;
    ctx.beginPath();
    ctx.moveTo(head[0] + sx * long, head[1] + sy * long);
    ctx.lineTo(head[0] - sx * long * 0.7 - sy * half, head[1] - sy * long * 0.7 + sx * half);
    ctx.lineTo(head[0] - sx * long * 0.7 + sy * half, head[1] - sy * long * 0.7 - sx * half);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.fill();
}

// Screen points and heading for one missile, from its cached path. `refLng` shifts the path to the world
// copy on screen; otherwise a strike across the dateline would be drawn 360° away from its target.
function projGeom(p, track, project, occluded, refLng) {
    const alt = ALT[p.type] || 60;
    const lift = (f) => (p.altStart != null ? p.altStart * (1 - f) : Math.sin(f * Math.PI));
    const shift = 360 * Math.round((refLng - sampleTrack(track, p.progress)[0]) / 360);
    // The nose uses the exact path (`exact`), since the cache can be ~30 km off near the poles and hits are
    // worked out on the exact path. The trail uses the cache.
    const screenAt = (f, exact) => {
        let lng, lat;
        if (exact) {
            const g = trackPoint(p, f);
            lng = unwrapLng(g[0], sampleTrack(track, f)[0]) + shift; // pin to the cached frame's world copy
            lat = g[1];
        } else {
            const g = sampleTrack(track, f);
            lng = g[0] + shift;
            lat = g[1];
        }
        if (occluded(lng, lat)) return null; // far side of the globe
        const [x, y] = project(lng, lat);
        return [x, y - lift(f) * alt];
    };
    const cap = p.sub ? SUB_SAMPLES : SAMPLES;
    const n = clamp(Math.round(SAMPLES * p.progress * 2), 5, cap);
    const pts = [];
    for (let i = 0; i < n; i++) pts.push(screenAt((p.progress * i) / n));
    pts.push(screenAt(p.progress, true)); // trail tip joins the exact head
    const head = pts[pts.length - 1];
    let deg = 0;
    if (head) {
        // Nose heading from an explicit behind-point on the actual flown track, so
        // the sprite faces its direction of travel in both flat and globe modes.
        const back = screenAt(Math.max(0, p.progress - 0.03));
        const fwd =
            back && Math.hypot(head[0] - back[0], head[1] - back[1]) > 0.4
                ? null
                : screenAt(Math.min(1, p.progress + 0.03)); // launch instant: aim at the next step instead
        const ref = fwd || back || head;
        const dx = fwd ? ref[0] - head[0] : head[0] - ref[0];
        const dy = fwd ? ref[1] - head[1] : head[1] - ref[1];
        deg = screenHeadingDeg(dx, dy);
    }
    return {pts, head: head || null, deg};
}

// Screen points and heading for one interceptor. It climbs in a straight line, as stepInterceptors moves it,
// and faces along its last step (it.pLng/pLat) so it never flips around just before it hits.
function intGeom(it, project, occluded, refLng) {
    const clng = unwrapLng(it.lng, it.fromLng);
    // Anchor the whole leg (continuous in the launch battery's frame) to the
    // viewport's world copy — see projGeom's refLng note.
    const shift = 360 * Math.round((refLng - clng) / 360);
    const lift = (it.altNorm || 0) * 72;
    const screenAt = (f) => {
        const lng = it.fromLng + (clng - it.fromLng) * f + shift;
        const lat = it.fromLat + (it.lat - it.fromLat) * f;
        if (occluded(lng, lat)) return null; // far side of the globe
        const [x, y] = project(lng, lat);
        return [x, y - lift * f];
    };
    const pts = [];
    for (let i = 0; i <= INT_SAMPLES; i++) pts.push(screenAt(i / INT_SAMPLES));
    const head = pts[pts.length - 1];
    let deg = 0;
    if (head) {
        if (it.pLng != null) {
            // Face the direction actually flown this tick. Subtracting the same lift
            // from the back point cancels it, so the nose tracks the ground heading.
            const plng = unwrapLng(it.pLng, it.fromLng) + shift;
            const [bx, by] = project(plng, it.pLat);
            deg = screenHeadingDeg(head[0] - bx, head[1] - (by - lift));
        } else {
            // Launch instant, before any previous fix: aim at the lead point ahead.
            const tlng = unwrapLng(it.toLng, it.fromLng) + shift;
            const [tx, ty] = project(tlng, it.toLat);
            deg = screenHeadingDeg(tx - head[0], ty - lift - head[1]);
        }
    }
    return {pts, head: head || null, deg};
}

// A laser beam's two screen ends: the battery and the target at its height, shifted like intGeom.
function beamGeom(it, project, occluded, refLng) {
    const tlng0 = unwrapLng(it.toLng, it.fromLng);
    const shift = 360 * Math.round((refLng - tlng0) / 360);
    const flng = it.fromLng + shift;
    const tlng = tlng0 + shift;
    if (occluded(flng, it.fromLat) || occluded(tlng, it.toLat)) return null; // over the horizon
    const [ax, ay] = project(flng, it.fromLat);
    const [bx, by] = project(tlng, it.toLat);
    return {a: [ax, ay], b: [bx, by - (it.tgtAlt || 0) * 72]};
}

// A flickering laser beam. Only for looks, so the flicker can use the real clock.
function drawBeam(ctx, a, b, now) {
    const flick = 0.82 + 0.18 * Math.sin(now * 0.05);
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.strokeStyle = rgba(BEAM_GLOW, 0.26 * flick);
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = rgba(BEAM_GLOW, 0.85 * flick);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = rgba(BEAM_CORE, 0.95);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(a[0], a[1], 4.5 * flick, 0, Math.PI * 2);
    ctx.fillStyle = rgba(BEAM_GLOW, 0.5);
    ctx.fill();
    ctx.restore();
}

// A C-RAM tracer: moving dashes along the path, so it looks like a stream of bullets. Null marks a gap.
function drawTracer(ctx, pts, now) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.setLineDash([3.5, 5]);
    ctx.lineDashOffset = -(now * 0.35) % 12;
    let run = [];
    const flush = () => {
        if (run.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(run[0][0], run[0][1]);
            for (let i = 1; i < run.length; i++) ctx.lineTo(run[i][0], run[i][1]);
            ctx.strokeStyle = rgba(INT_TRAIL, 0.32);
            ctx.lineWidth = 3.4;
            ctx.stroke();
            ctx.strokeStyle = rgba("#ffffff", 0.95);
            ctx.lineWidth = 1.3;
            ctx.stroke();
        }
        run = [];
    };
    for (const p of pts) {
        if (!p) flush();
        else run.push(p);
    }
    flush();
    ctx.restore();
}

// Every burst still playing. They are painted here instead of being elements, because a volley landing at once
// is hundreds of moving layers, which the browser can't blend fast enough.
const bursts = new WeakMap(); // explosion -> its layers
function drawBursts(ctx, map, explosions, project, occluded, w, h) {
    if (!explosions?.length) return;
    const now = performance.now();
    const zoom = parseFloat(map.getContainer().style.getPropertyValue("--db-fx-scale")) || 1;
    const still = calmMotion();
    for (const x of explosions) {
        const age = now - (x.until - EXPLOSION_LIFE_MS);
        if (x.kind === "kill" || age >= EXPLOSION_LIFE_MS || occluded(x.lng, x.lat)) continue;
        const [px, py] = project(x.lng, x.lat);
        if (px < -260 || py < -260 || px > w + 260 || py > h + 260) continue;
        // Turned by its place, so bursts side by side never look alike.
        if (!bursts.has(x))
            bursts.set(
                x,
                burstLayers(x.kind, Math.abs(Math.round((x.lng * 53 + x.lat * 97) * 10)) % 360, EXPLOSION_LIFE_MS),
            );
        drawBurst(ctx, px, py - (x.alt || 0) * 70, bursts.get(x), age, zoom, still);
    }
}

// One frame: redraws every trail and missile, without React, at the map's frame rate.
function update(map, data, canvas, tracks) {
    if (!map || !data || !canvas) return;
    const {projectiles, interceptors, aircraft, mySlot, relation, explosions} = data;
    // The size comes from the camera, because asking the page makes it lay out again on every frame.
    const box = map.transform || map.getCanvas();
    const w = box.width,
        hgt = box.height,
        dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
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

    const trails = [],
        heads = [];
    // Missiles shrink with the planet, so a far view of a big attack is points of light, not blobs.
    const near = clamp(0.62 + (map.getZoom() - 3) * 0.2, 0.5, 1.35);
    for (const p of projectiles) {
        const wh = WARHEADS[p.warhead] || WARHEADS.standard;
        const tint = TINTS[sideOf(p.slot, mySlot, relation)];
        // Ground track is immutable per projectile id in solo play; trackFor
        // revalidates the geometry for the online prediction/snapshot case.
        const track = trackFor(tracks, p);
        const {pts, head, deg} = projGeom(p, track, project, occluded, refLng);
        // Weapons fired from aircraft get thinner trails: thinnest for air-to-air missiles, a bit wider for bombs.
        const muniWidth = p.muni === "a2a" ? 1.2 : p.muni === "bomb" ? 1.6 : null;
        const width = muniWidth ?? (p.sub ? 1.2 : wh.trailW || 2.4);
        trails.push({pts, tint, width: width * near});
        if (head) heads.push({head, deg, tint, size: (p.sub ? 8 : p.muni ? 9 : 9 + width * 3) * near});
    }
    // Evict tracks for projectiles that no longer exist. Sized checks keep this
    // O(1) until the cache actually outgrows the live set.
    if (tracks.size > projectiles.length * 2 + 64) {
        const live = new Set();
        for (const p of projectiles) live.add(p.id);
        for (const id of tracks.keys()) if (!live.has(id)) tracks.delete(id);
    }
    for (const a of aircraft || []) {
        const tint = TINTS[sideOf(a.slot, mySlot, relation)];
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
        if (pts.length > 1) trails.push({pts, tint, width: near, strength: 0.6});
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
            trails.push({pts, tint: INTERCEPTOR, width: 1.5 * near});
        }
        const size = variant === "thaad" ? 14 : variant === "cram" ? 6 : 11;
        if (head) heads.push({head, deg, tint: INTERCEPTOR, size: size * near});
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
    drawBursts(ctx, map, explosions, project, occluded, w, hgt);
    const glow = trails.length <= GLOW_LOD_TRAILS;
    for (const tr of trails) drawTrail(ctx, tr.pts, tr.tint, tr.width, w, hgt, glow, tr.strength);
    // Light adds up where missiles cross.
    ctx.globalCompositeOperation = "lighter";
    for (const h of heads)
        if (h.head[0] > -30 && h.head[1] > -30 && h.head[0] < w + 30 && h.head[1] < hgt + 30)
            drawHead(ctx, h.head, h.deg, h.tint, h.size, near > 0.6);
    ctx.globalCompositeOperation = "source-over";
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

export default function SkyLayer({
    map,
    projectiles,
    interceptors,
    aircraft,
    mySlot = null,
    relation = null,
    explosions = null,
}) {
    const canvasRef = useRef(null);
    const dataRef = useRef(null); // latest committed projectiles/interceptors/aircraft
    const tracksRef = useRef(new Map()); // projectile id -> cached ground-track polyline
    const lastPaintRef = useRef(0); // when a map-render-driven update last ran

    // Frame-lock the imperative update to the map's own paint loop.
    useEffect(() => {
        if (!map) return;
        const h = () => {
            lastPaintRef.current = performance.now();
            update(map, dataRef.current, canvasRef.current, tracksRef.current);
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
        dataRef.current = {projectiles, interceptors, aircraft, mySlot, relation, explosions};
        if (performance.now() - lastPaintRef.current > PAINT_FRESH_MS) {
            update(map, dataRef.current, canvasRef.current, tracksRef.current);
        }
    });

    // A burst has to keep moving between ticks even when the camera and the map are still.
    const live = !!explosions?.some((x) => x.kind !== "kill");
    useEffect(() => {
        if (!map || !live) return;
        let frame;
        const tick = () => {
            frame = requestAnimationFrame(tick);
            if (performance.now() - lastPaintRef.current > BURST_FRESH_MS) {
                lastPaintRef.current = performance.now();
                update(map, dataRef.current, canvasRef.current, tracksRef.current);
            }
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [map, live]);

    if (!map) return null;
    return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-2" />;
}
