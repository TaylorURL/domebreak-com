import {useEffect, useLayoutEffect, useRef} from "react";
import {trackPoint, WARHEADS} from "../../models/worlds/World.js";
import {screenHeadingDeg, unwrapLng} from "../../utils/geo/GeoUtility.js";
import {clamp, clamp01, norm01} from "../../utils/math/MathUtility.js";

// Draws missiles, interceptors and their ribbons on one canvas over the map, lifted into an arc. update()
// redraws it on every map frame, so they stay locked to the map while panning.

// A missile's path never changes after launch, so it is worked out once and cached (doing it every frame
// caused the lag in big attacks).

// How high (px) each launcher's arc rises on screen. Orbital strikes come from orbit, so theirs is highest.
const ALT = {silo: 92, launcher: 48, hypersonicbty: 26, orbitalstrike: 140, "sub-ssbn": 88, "sub-ssn": 60};
const SAMPLES = 20;
const SUB_SAMPLES = 8; // MIRV sub-warheads dive short lanes — fewer points
const INT_SAMPLES = 10; // interceptor trails are short — fewer points
// Segments in a cached path. At 32 the error stays under a pixel at any zoom.
const TRACK_N = 32;
// Skip the React-side update if the map painted within this many ms: under two sim ticks (~66ms), so updates
// take over quickly if painting stops.
const PAINT_FRESH_MS = 40;
// Above this many ribbons the wide glow is skipped, and above the second one the hot center too.
const GLOW_LOD = 110;
const HOT_LOD = 220;
// The canvas never goes past this density: the ribbons are soft enough that more only costs fill.
const MAX_DPR = 2;
// Ribbons thin out as the camera pulls back, so a world war doesn't bury the world.
const RIBBON_ZOOM = [1.6, 3.4];
const RIBBON_MIN = 0.55;
// Missiles are colored by owner: the player's white-hot over blue, an ally's cyan, anyone else's red, and all
// interceptors pale cyan. Plain hex because these are canvas colors written every frame.
const OWN = {core: "#3d76ff", hot: "#ffffff"};
const ALLY = {core: "#5fa8ff", hot: "#e6f2ff"};
const HOSTILE = {core: "#e0574f", hot: "#ffe3e0"};
const SHIELD = {core: "#9ecbff", hot: "#ffffff"};
const INT_WIDTH = 1.5;
// Length and half-width in px of the missile drawn at the nose of a ribbon, by warhead.
const HEADS = {
    standard: [22, 5.2],
    cluster: [22, 7],
    hgv: [29, 4.4],
    thermo: [27, 7.6],
    sicbm: [23, 6],
    thermomirv: [27, 8.4],
};
const INT_HEADS = {thaad: [21, 4.6], "": [17, 4]};
// Batteries with their own look: THAAD's bigger dart, the C-RAM's gun tracer, and the laser's beam
// (no dart). All others use the default dart.
const INT_VARIANT = {thaad: "thaad", cram: "cram", laser: "laser"};
const intVariant = (t) => INT_VARIANT[t] || "";
// The laser: a white-hot core inside a pale cyan bolt.
const BEAM_CORE = "#ffffff";
const BEAM_GLOW = "#9ecbff";

function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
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

// Appends a ribbon's outline to the path: a strip around `pts` that swells from a point at the tail to `half`
// px either side at the nose. `from` skips the part of the tail before that fraction.
function ribbonPath(ctx, pts, first, stop, last, half, from) {
    const start = Math.max(first, Math.floor(last * from));
    if (stop - start < 1) return;
    const right = [];
    for (let i = start; i <= stop; i++) {
        const a = pts[Math.max(first, i - 1)];
        const b = pts[Math.min(stop, i + 1)];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        const f = (i / last - from) / (1 - from);
        const h = half * (0.08 + 0.92 * Math.pow(Math.max(0, f), 1.4));
        const nx = (-dy / len) * h;
        const ny = (dx / len) * h;
        if (i === start) ctx.moveTo(pts[i][0] + nx, pts[i][1] + ny);
        else ctx.lineTo(pts[i][0] + nx, pts[i][1] + ny);
        right.push(pts[i][0] - nx, pts[i][1] - ny);
    }
    for (let i = right.length - 2; i >= 0; i -= 2) ctx.lineTo(right[i], right[i + 1]);
    ctx.closePath();
}

// Draws one ribbon from tail to nose (null marks a gap behind the globe): a wide glow, the owner's color, then
// a white-hot center near the nose. Each is one filled shape, brightening toward the nose.
function drawRibbon(ctx, pts, ink, width, cw, ch, glow, hot) {
    const last = pts.length - 1;
    if (last < 1) return;
    let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
    let tail = null;
    let nose = null;
    const runs = [];
    let first = -1;
    for (let i = 0; i <= last; i++) {
        const p = pts[i];
        if (!p) {
            if (first >= 0 && i - first > 1) runs.push([first, i - 1]);
            first = -1;
            continue;
        }
        if (first < 0) first = i;
        tail ||= p;
        nose = p;
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
    }
    if (first >= 0 && last > first) runs.push([first, last]);
    if (!runs.length || maxX < -40 || minX > cw + 40 || maxY < -40 || minY > ch + 40) return;
    const paint = (half, color, tailAlpha, noseAlpha, from) => {
        const g = ctx.createLinearGradient(tail[0], tail[1], nose[0], nose[1]);
        g.addColorStop(from, rgba(color, tailAlpha));
        g.addColorStop(1, rgba(color, noseAlpha));
        ctx.fillStyle = g;
        ctx.beginPath();
        for (const [a, b] of runs) ribbonPath(ctx, pts, a, b, last, half, from);
        ctx.fill();
    };
    if (glow) paint(width * 4.2, ink.core, 0, 0.34, 0);
    paint(width * 2, ink.core, 0.12, 1, 0);
    if (hot) paint(width * 0.85, ink.hot, 0, 1, 0.42);
}

// Soft discs of light, drawn once per color and stamped behind every head.
const glowStamps = new Map();
const GLOW_PX = 96;

function glowStamp(color) {
    let c = glowStamps.get(color);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = c.height = GLOW_PX;
    const ctx = c.getContext("2d");
    const h = GLOW_PX / 2;
    const g = ctx.createRadialGradient(h, h, 0, h, h, h);
    g.addColorStop(0, rgba(color, 0.95));
    g.addColorStop(0.28, rgba(color, 0.42));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, GLOW_PX, GLOW_PX);
    glowStamps.set(color, c);
    return c;
}

// The missile itself: a finned dart in white over a dark keyline, nose along its heading.
function drawHead(ctx, {head, deg, size, ink}, scale) {
    const [len, half] = size;
    const g = len * 2.5 * scale;
    ctx.drawImage(glowStamp(ink.core), head[0] - g / 2, head[1] - g / 2, g, g);
    ctx.save();
    ctx.translate(head[0], head[1]);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(0, -len * 0.6);
    ctx.lineTo(half * 0.62, -len * 0.18);
    ctx.lineTo(half * 0.62, len * 0.2);
    ctx.lineTo(half * 1.35, len * 0.46);
    ctx.lineTo(0, len * 0.3);
    ctx.lineTo(-half * 1.35, len * 0.46);
    ctx.lineTo(-half * 0.62, len * 0.2);
    ctx.lineTo(-half * 0.62, -len * 0.18);
    ctx.closePath();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "#04070c";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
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
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.strokeStyle = rgba(BEAM_GLOW, 0.85 * flick);
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = rgba(BEAM_CORE, 0.95);
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(a[0], a[1], 8 * flick, 0, Math.PI * 2);
    ctx.fillStyle = rgba(BEAM_GLOW, 0.5);
    ctx.fill();
    ctx.restore();
}

// A C-RAM tracer: moving dashes along the path, so it looks like a stream of bullets. Null marks a gap.
function drawTracer(ctx, pts, now) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -(now * 0.35) % 12;
    let run = [];
    const flush = () => {
        if (run.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(run[0][0], run[0][1]);
            for (let i = 1; i < run.length; i++) ctx.lineTo(run[i][0], run[i][1]);
            ctx.strokeStyle = rgba(SHIELD.core, 0.4);
            ctx.lineWidth = 6;
            ctx.stroke();
            ctx.strokeStyle = rgba("#ffffff", 0.95);
            ctx.lineWidth = 2.4;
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

// One frame: redraws every ribbon and head, without React, at the map's frame rate.
function update(map, data, canvas, tracks) {
    if (!map || !data || !canvas) return;
    const {projectiles, interceptors, aircraft, mySlot, relation} = data;
    const c = map.getContainer();
    const w = c.clientWidth,
        hgt = c.clientHeight,
        dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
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

    const [far, near] = RIBBON_ZOOM;
    const scale = RIBBON_MIN + (1 - RIBBON_MIN) * norm01(map.getZoom(), far, near);
    const trails = [];
    const heads = [];
    for (const p of projectiles) {
        const warhead = WARHEADS[p.warhead] ? p.warhead : "standard";
        const ink = inkOf(p.slot, mySlot, relation);
        // Ground track is immutable per projectile id in solo play; trackFor
        // revalidates the geometry for the online prediction/snapshot case.
        const track = trackFor(tracks, p);
        const {pts, head, deg} = projGeom(p, track, project, occluded, refLng);
        // Weapons fired from aircraft get thinner trails: thinnest for air-to-air missiles, a bit wider for bombs.
        const muniWidth = p.muni === "a2a" ? 1.5 : p.muni === "bomb" ? 2 : null;
        trails.push({pts, ink, width: muniWidth ?? (p.sub ? 1.3 : WARHEADS[warhead].trailW || 2.4)});
        if (head) heads.push({head, deg, ink, size: HEADS[warhead] || HEADS.standard, k: p.sub || p.muni ? 0.7 : 1});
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
        if (pts.length > 1) trails.push({pts, ink: inkOf(a.slot, mySlot, relation), width: 0.8});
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
            trails.push({pts, ink: SHIELD, width: INT_WIDTH});
            if (head) heads.push({head, deg, ink: SHIELD, size: INT_HEADS[variant], k: 1});
        }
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
    const glow = trails.length <= GLOW_LOD;
    const hot = trails.length <= HOT_LOD;
    for (const tr of trails) drawRibbon(ctx, tr.pts, tr.ink, tr.width * scale, w, hgt, glow, hot);
    const now = performance.now();
    for (const pts of tracers) drawTracer(ctx, pts, now);
    for (const b of beams) drawBeam(ctx, b.a, b.b, now); // beams sit on top of the ribbons
    for (const h of heads)
        if (h.head[0] > -40 && h.head[0] < w + 40 && h.head[1] > -40 && h.head[1] < hgt + 40)
            drawHead(ctx, h, scale * h.k);
}

// Whose missile this is, for its color. With no player (the landing page) everything is the player's; with no
// relations, everyone else counts as hostile.
function inkOf(slot, mySlot, relation) {
    if (mySlot == null || slot === mySlot) return OWN;
    return relation?.(slot) === "ally" ? ALLY : HOSTILE;
}

export default function SkyLayer({map, projectiles, interceptors, aircraft, mySlot = null, relation = null}) {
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
        dataRef.current = {projectiles, interceptors, aircraft, mySlot, relation};
        if (performance.now() - lastPaintRef.current > PAINT_FRESH_MS) {
            update(map, dataRef.current, canvasRef.current, tracksRef.current);
        }
    });

    if (!map) return null;
    return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-2" />;
}
