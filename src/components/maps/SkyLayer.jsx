import {useEffect, useLayoutEffect, useRef} from "react";
import {trackPoint, WARHEADS} from "../../models/worlds/World.js";
import {countdownSprite, missileSprite} from "../../services/maps/MissileSpriteService.js";
import {secondsToImpact} from "../../utils/strikes/StrikeUtility.js";
import {screenHeadingDeg, unwrapLng} from "../../utils/geo/GeoUtility.js";
import {clamp, clamp01} from "../../utils/math/MathUtility.js";

// Draws missiles, interceptors and their tracks on one canvas, lifted into an arc. A track is solid behind the
// missile and dashed ahead to where it will land, with the seconds left written beside it. update() redraws it
// all on every map frame, so it stays locked to the map while panning.

// A missile's path never changes after launch, so it is worked out once and cached (doing it every frame
// caused the lag in big attacks).

// How high (px) each launcher's arc rises on screen. Orbital strikes come from orbit, so theirs is highest.
const ALT = {silo: 92, launcher: 48, hypersonicbty: 26, orbitalstrike: 140, "sub-ssbn": 88, "sub-ssn": 60};
const SAMPLES = 20;
const SUB_SAMPLES = 8; // MIRV sub-warheads dive short lanes — fewer points
const INT_SAMPLES = 10; // interceptor trails are short — fewer points
// Segments in a cached path. At 32 the error stays under a pixel at any zoom.
const TRACK_N = 32;
// Skip the React-side update if the map painted within this many ms: under one sim step, so a missile still
// moves every step when the map itself is still.
const PAINT_FRESH_MS = 20;
// Above this many missiles only the ones aimed at the player keep their dashed path and countdown.
const AHEAD_LOD = 48;
const AHEAD_SAMPLES = 14;
// Countdown plates closer than this (px) to one already drawn are left out.
const LABEL_GAP = [46, 20];
// Above this many trails the wide smoke is skipped, which halves the drawing work in big attacks.
const VAPOR_LOD_TRAILS = 140;
// Above this many trails each one is drawn at one width instead of three tapered bands (see drawTrail).
const TAPER_LOD_TRAILS = 90;
// The trail's three bands, nose to tail, as multiples of its width: the smoke widens toward the tail and
// the bright core narrows and fades.
const VAPOR_BAND_W = [0.62, 2.4, 4.17];
const CORE_BAND_W = [0.92, 0.58, 0.25];
const CORE_BAND_A = [0.9, 0.55, 0.22];
// The smoke also fades in three steps, so the change in width and brightness happen at the same spot and
// no edge shows.
const VAPOR_BAND_A = [0.62, 0.42, 0.2];
const AIR_VAPOR_BAND_A = [0.3, 0.2, 0.1];
const AIR_CORE_BAND_A = [0.95, 0.6, 0.3];
// An interceptor leaves one plain bright line and no smoke, so it is never taken for a missile.
const INT_CORE_BAND_A = [1, 0.8, 0.4];
// Missiles are colored by owner: the player's blue, an ally's paler blue, anyone else's red, and all
// interceptors icy blue. Plain hex because these are canvas colors written every frame.
const INK = {
    own: {core: "#dbe7ff", smoke: "#3d76ff", mark: "#3d76ff"},
    ally: {core: "#b9d8ff", smoke: "#5fa8ff", mark: "#5fa8ff"},
    hostile: {core: "#ffc9c3", smoke: "#e0574f", mark: "#e0574f"},
};
const INT_TRAIL = "#9ecbff";
const INT_CORE = "#e2f0ff";
const INT_TRAIL_W = 1.8;
// Batteries with their own look: THAAD's bigger dart, the C-RAM's gun tracer, and the laser's beam
// (no sprite). All others use the default dart.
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

// Draws one trail from tail to nose (null marks a gap behind the globe): wide smoke, then a bright core.
// Three bands instead of a smooth taper keep it to three strokes; parts off screen aren't drawn.
function drawTrail(ctx, pts, core, smoke, width, cw, ch, vapor, taper, coreAlpha, vaporAlpha) {
    const last = pts.length - 1;
    if (last < 1) return;
    let run = [];
    let visible = false;
    let band = taper ? 2 : 1;
    const flush = () => {
        if (run.length >= 2 && visible) {
            ctx.beginPath();
            ctx.moveTo(run[0][0], run[0][1]);
            for (let i = 1; i < run.length; i++) ctx.lineTo(run[i][0], run[i][1]);
            if (vapor && vaporAlpha) {
                ctx.globalAlpha = vaporAlpha[band];
                ctx.strokeStyle = smoke;
                ctx.lineWidth = width * VAPOR_BAND_W[band];
                ctx.stroke();
            }
            ctx.globalAlpha = coreAlpha[band];
            ctx.strokeStyle = core;
            ctx.lineWidth = Math.max(0.5, width * CORE_BAND_W[band]);
            ctx.stroke();
        }
        run = [];
        visible = false;
    };
    // Checked per segment, not per point: zoomed in, a segment can cross the screen with both ends off it.
    const sees = (a, b) =>
        Math.min(a[0], b[0]) < cw + 60 &&
        Math.max(a[0], b[0]) > -60 &&
        Math.min(a[1], b[1]) < ch + 60 &&
        Math.max(a[1], b[1]) > -60;
    let prev = null;
    for (let i = 0; i <= last; i++) {
        const p = pts[i];
        if (!p) {
            flush();
            prev = null;
            continue;
        }
        // 0 is the tail sample and `last` the nose, so the band index counts down.
        const b = taper ? 2 - Math.min(2, Math.floor((i / last) * 3)) : 1;
        if (prev && !visible && sees(prev, p)) visible = true;
        else if (!prev && !visible && sees(p, p)) visible = true;
        if (b !== band) {
            run.push(p); // close this band on the boundary point
            flush();
            band = b;
            visible = false; // the next band re-earns its own visibility
        }
        run.push(p);
        prev = p;
    }
    flush();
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

// Copies one painted sprite onto the canvas, turned to its heading.
function stamp(ctx, sprite, head, deg) {
    const turn = (deg * Math.PI) / 180;
    ctx.save();
    ctx.translate(head[0], head[1]);
    ctx.rotate(turn);
    ctx.drawImage(sprite.image, -sprite.width / 2, -sprite.height / 2, sprite.width, sprite.height);
    ctx.restore();
}

// The path still to fly, ending on the ground at the target. Null where the globe hides it.
function aheadPoints(p, track, project, occluded, refLng) {
    const alt = ALT[p.type] || 60;
    const shift = 360 * Math.round((refLng - sampleTrack(track, p.progress)[0]) / 360);
    const pts = [];
    for (let i = 0; i <= AHEAD_SAMPLES; i++) {
        const f = p.progress + ((1 - p.progress) * i) / AHEAD_SAMPLES;
        const g = sampleTrack(track, f);
        if (occluded(g[0] + shift, g[1])) {
            pts.push(null);
            continue;
        }
        const [x, y] = project(g[0] + shift, g[1]);
        const lift = p.altStart != null ? p.altStart * (1 - f) : Math.sin(f * Math.PI);
        pts.push([x, y - lift * alt]);
    }
    return pts;
}

function strokePoints(ctx, pts) {
    ctx.beginPath();
    let open = false;
    for (const p of pts) {
        if (!p) open = false;
        else if (open) ctx.lineTo(p[0], p[1]);
        else {
            ctx.moveTo(p[0], p[1]);
            open = true;
        }
    }
    ctx.stroke();
}

// The predicted impact point: a ring with four ticks, drawn once however many missiles share it.
function drawAim(ctx, [x, y], color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
    ]) {
        ctx.moveTo(x + dx * 6, y + dy * 6);
        ctx.lineTo(x + dx * 13, y + dy * 13);
    }
    ctx.stroke();
}

const onScreen = (p, w, h, pad) => p && p[0] > -pad && p[1] > -pad && p[0] < w + pad && p[1] < h + pad;

// One frame: redraws every track, missile and countdown, without React, at the map's frame rate.
function update(map, data, canvas, tracks) {
    if (!map || !data || !canvas) return;
    const {projectiles, interceptors, aircraft, mySlot, relation} = data;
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

    const trails = [],
        ahead = [],
        heads = [],
        labels = [];
    const aims = new Map();
    const crowded = projectiles.length > AHEAD_LOD;
    for (const p of projectiles) {
        const wh = WARHEADS[p.warhead] || WARHEADS.standard;
        const side = sideOf(p.slot, mySlot, relation);
        // Ground track is immutable per projectile id in solo play; trackFor
        // revalidates the geometry for the online prediction/snapshot case.
        const track = trackFor(tracks, p);
        const {pts, head, deg} = projGeom(p, track, project, occluded, refLng);
        // Weapons fired from aircraft get thinner trails: thinnest for air-to-air missiles, a bit wider for bombs.
        const muniWidth = p.muni === "a2a" ? 1.5 : p.muni === "bomb" ? 2 : null;
        const ink = INK[side];
        trails.push({
            pts,
            core: ink.core,
            smoke: ink.smoke,
            width: muniWidth ?? (p.sub ? 1.5 : wh.trailW || 2.4),
            coreAlpha: CORE_BAND_A,
            vaporAlpha: VAPOR_BAND_A,
        });
        if (head) heads.push([missileSprite(p.muni || (p.sub ? "sub" : p.warhead), side, ink.mark), head, deg]);
        // An air-to-air missile chases a moving plane, so it has no fixed point to land on.
        if (p.homing || (crowded && !(side === "hostile" && data.aimedAtMe?.has(p.targetId)))) continue;
        const path = aheadPoints(p, track, project, occluded, refLng);
        if (!p.sub || !crowded) ahead.push([path, ink.mark]);
        const end = path[path.length - 1];
        if (end) aims.set(`${Math.round(p.toLng * 4)}|${Math.round(p.toLat * 4)}|${side}`, [end, ink.mark]);
        const left = p.sub ? null : secondsToImpact(p);
        if (head && left != null) labels.push({head, left, color: ink.mark, first: side === "hostile" ? 0 : 1});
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
                core: INK[sideOf(a.slot, mySlot, relation)].core,
                smoke: INK[sideOf(a.slot, mySlot, relation)].smoke,
                width: 0.9,
                coreAlpha: AIR_CORE_BAND_A,
                vaporAlpha: AIR_VAPOR_BAND_A,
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
                core: INT_CORE,
                width: INT_TRAIL_W,
                coreAlpha: INT_CORE_BAND_A,
            });
        }
        if (head && variant !== "cram")
            heads.push([missileSprite(variant === "thaad" ? "heavydart" : "dart", "int", INT_TRAIL), head, deg]);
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
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.72;
    for (const [pts, color] of ahead) {
        ctx.strokeStyle = color;
        strokePoints(ctx, pts);
    }
    ctx.setLineDash([]);
    for (const [end, color] of aims.values()) if (onScreen(end, w, hgt, 20)) drawAim(ctx, end, color);
    const vapor = trails.length <= VAPOR_LOD_TRAILS;
    const taper = trails.length <= TAPER_LOD_TRAILS;
    for (const tr of trails)
        drawTrail(ctx, tr.pts, tr.core, tr.smoke, tr.width, w, hgt, vapor, taper, tr.coreAlpha, tr.vaporAlpha);
    ctx.globalAlpha = 1; // the beams and tracers below carry their own alpha
    const now = performance.now();
    for (const pts of tracers) drawTracer(ctx, pts, now);
    for (const b of beams) drawBeam(ctx, b.a, b.b, now); // beams sit on top of the plumes
    for (const [sprite, head, deg] of heads) if (onScreen(head, w, hgt, 30)) stamp(ctx, sprite, head, deg);
    // The soonest strikes on the player are written first, so a crowd drops the least urgent.
    labels.sort((a, b) => a.first - b.first || a.left - b.left);
    const drawn = [];
    for (const {head, left, color} of labels) {
        if (!onScreen(head, w, hgt, 0)) continue;
        if (drawn.some((d) => Math.abs(d[0] - head[0]) < LABEL_GAP[0] && Math.abs(d[1] - head[1]) < LABEL_GAP[1]))
            continue;
        drawn.push(head);
        const plate = countdownSprite(`${Math.ceil(left)}s`, color);
        ctx.drawImage(plate.image, Math.round(head[0]) + 12, Math.round(head[1]) - 9, plate.width, plate.height);
    }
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
    aimedAtMe,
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
        dataRef.current = {projectiles, interceptors, aircraft, mySlot, relation, aimedAtMe};
        if (performance.now() - lastPaintRef.current > PAINT_FRESH_MS) {
            update(map, dataRef.current, canvasRef.current, tracksRef.current);
        }
    });

    if (!map) return null;
    return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-2" />;
}
