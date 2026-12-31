// Path finding on a 0.25-degree grid, then straightened into a few waypoints. seaRoute
// keeps ships on water and landRoute keeps armies on land, using the same search.
import {SEA_B64, SEA_H, SEA_W} from "../../constants/geo/SeaGridConstants.js";
import {clamp} from "../math/MathUtility.js";

const STEP = 360 / SEA_W;
const bits = (() => {
    const bin = atob(SEA_B64);
    const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a;
})();

const wrapLng = (lng) => ((lng + 540) % 360) - 180;
const colOf = (lng) => ((Math.floor((lng + 180) / STEP) % SEA_W) + SEA_W) % SEA_W;
const rowOf = (lat) => clamp(Math.floor((lat + 90) / STEP), 0, SEA_H - 1);
const seaCell = (r, c) => (bits[(r * SEA_W + c) >> 3] >> ((r * SEA_W + c) & 7)) & 1;
// Land is everything the water mask doesn't claim (non-navigable inland water
// reads as terrain — armies may cross it, ships may not).
const landCell = (r, c) => !seaCell(r, c);
const cellLng = (c) => -180 + (c + 0.5) * STEP;
const cellLat = (r) => -90 + (r + 0.5) * STEP;

// True where a ship may float: navigable water only. Landlocked and otherwise
// unreachable water is not in the mask and reads as land here.
export function isSea(lng, lat) {
    return !!seaCell(rowOf(lat), colOf(lng));
}

const R = 6371,
    toRad = Math.PI / 180;

function havKm(lng1, lat1, lng2, lat2) {
    const dLa = (lat2 - lat1) * toRad,
        dLo = (lng2 - lng1) * toRad;
    const a = Math.sin(dLa / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(Math.min(1, a)));
}

// Coastal units often sit in a cell counted as the wrong terrain, so this finds the
// nearest usable cell.
function snapTo(lng, lat, ok, maxRing = 8) {
    const r0 = rowOf(lat),
        c0 = colOf(lng);
    if (ok(r0, c0)) return r0 * SEA_W + c0;
    for (let ring = 1; ring <= maxRing; ring++) {
        let best = -1,
            bestD = Infinity;
        for (let dr = -ring; dr <= ring; dr++)
            for (let dc = -ring; dc <= ring; dc++) {
                if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
                const r = r0 + dr;
                if (r < 0 || r >= SEA_H) continue;
                const c = (((c0 + dc) % SEA_W) + SEA_W) % SEA_W;
                if (!ok(r, c)) continue;
                const d = havKm(lng, lat, cellLng(c), cellLat(r));
                if (d < bestD) {
                    bestD = d;
                    best = r * SEA_W + c;
                }
            }
        if (best >= 0) return best;
    }
    return -1;
}

// Straight segment stays on walkable terrain the whole way, sampled at half-cell
// steps along its dominant axis so no single cell can be stepped over.
function clearPath(lng1, lat1, lng2, lat2, ok) {
    let dLng = wrapLng(lng2 - lng1);
    const dLat = lat2 - lat1;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dLng), Math.abs(dLat)) / (STEP / 2)));
    for (let i = 0; i <= n; i++) {
        const lng = wrapLng(lng1 + (dLng * i) / n),
            lat = lat1 + (dLat * i) / n;
        if (!ok(rowOf(lat), colOf(lng))) return false;
    }
    return true;
}

const DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
];

// Cell count of the routing grid — the size of every scratch and component array.
const _cellCount = SEA_W * SEA_H;

// Water near the coast costs a little extra, so ships keep off the shore when they can.
// It never blocks a cell, so straits and ports still work.
const COAST_PAD = 3;
// Extra km by distance from the coast; 0 is free. Each is under a cell's ~28 km width.
const COAST_COST = [0, 18, 7, 2];
let coastBand = null;

function buildCoastBand() {
    const band = new Uint8Array(SEA_W * SEA_H); // 0 = land seed or open water
    let frontier = [];
    for (let r = 0; r < SEA_H; r++)
        for (let c = 0; c < SEA_W; c++) {
            if (landCell(r, c)) frontier.push(r * SEA_W + c);
        }
    for (let d = 1; d <= COAST_PAD && frontier.length; d++) {
        const next = [];
        for (const cell of frontier) {
            const r = (cell / SEA_W) | 0,
                c = cell % SEA_W;
            for (const [dr, dc] of DIRS) {
                const nr = r + dr;
                if (nr < 0 || nr >= SEA_H) continue;
                const nc = (((c + dc) % SEA_W) + SEA_W) % SEA_W;
                const ni = nr * SEA_W + nc;
                if (band[ni] || landCell(nr, nc)) continue; // already banded or land
                band[ni] = d;
                next.push(ni);
            }
        }
        frontier = next;
    }
    return band;
}

function coastBandAt(r, c) {
    if (!coastBand) coastBand = buildCoastBand();
    return coastBand[r * SEA_W + c];
}

function coastCostAt(r, c) {
    return COAST_COST[coastBandAt(r, c)] || 0;
}

// Labels connected areas so "no path" between continents is answered at once instead of
// searching a whole landmass. It uses the same neighbor rule as the search.
function buildComponents(ok) {
    const comp = new Int32Array(_cellCount).fill(-1);
    const stack = new Int32Array(_cellCount);
    let next = 0;
    for (let seed = 0; seed < _cellCount; seed++) {
        const sr = (seed / SEA_W) | 0,
            sc = seed % SEA_W;
        if (comp[seed] !== -1 || !ok(sr, sc)) continue;
        const id = next++;
        let sp = 0;
        stack[sp++] = seed;
        comp[seed] = id;
        while (sp) {
            const cur = stack[--sp];
            const r = (cur / SEA_W) | 0,
                c = cur % SEA_W;
            for (const [dr, dc] of DIRS) {
                const nr = r + dr;
                if (nr < 0 || nr >= SEA_H) continue;
                const nc = (((c + dc) % SEA_W) + SEA_W) % SEA_W;
                if (!ok(nr, nc)) continue;
                if (dr && dc && !ok(r, nc) && !ok(nr, c)) continue; // same no-corner-slip rule as the search
                const ni = nr * SEA_W + nc;
                if (comp[ni] !== -1) continue;
                comp[ni] = id;
                stack[sp++] = ni;
            }
        }
    }
    return comp;
}

let _landComp = null,
    _seaComp = null;
const landComponents = () => (_landComp ??= buildComponents(landCell));
const seaComponents = () => (_seaComp ??= buildComponents(seaCell));

// Reused arrays, since making new ones per search costs about 30 MB each time. A stamp per
// search marks visited cells, so nothing needs clearing. Float32 here would loop forever.
const _g = new Float64Array(_cellCount);
const _f = new Float64Array(_cellCount);
const _from = new Int32Array(_cellCount);
const _stamp = new Uint32Array(_cellCount);
const _doneStamp = new Uint32Array(_cellCount);
let _gen = 0;

// Open a fresh generation. Wrapping would make stale cells read as visited, so the
// stamps are zeroed on the (astronomically rare) turnover.
function nextGen() {
    if (_gen === 0xffffffff) {
        _stamp.fill(0);
        _doneStamp.fill(0);
        _gen = 0;
    }
    return ++_gen;
}

// Returns waypoints, or null if there is no path. `opts.cellCost` adds extra cost per cell,
// and `opts.clear` is the straight-line test used when smoothing.
function gridRoute(aLng, aLat, bLng, bLat, ok, opts) {
    const cellCost = opts?.cellCost;
    const clear = opts?.clear || ((l1, la1, l2, la2) => clearPath(l1, la1, l2, la2, ok));
    const start = snapTo(aLng, aLat, ok),
        goal = snapTo(bLng, bLat, ok);
    if (start < 0 || goal < 0) return null;
    // Final waypoint: the exact click when it sits on walkable terrain, else the snapped cell.
    const clickOk = ok(rowOf(bLat), colOf(bLng));
    const endLng = clickOk ? bLng : cellLng(goal % SEA_W);
    const endLat = clickOk ? bLat : cellLat((goal / SEA_W) | 0);
    if (start === goal || clear(aLng, aLat, endLng, endLat)) return [{lng: wrapLng(endLng), lat: endLat}];
    // Separate areas have no path. This comes after the straight-line shortcut, which
    // can connect some pairs the step-by-step search can't.
    const comp = opts?.components?.();
    if (comp && comp[start] !== comp[goal]) return null;

    const gLng = cellLng(goal % SEA_W),
        gLat = cellLat((goal / SEA_W) | 0);
    const gen = nextGen();
    const getG = (i) => (_stamp[i] === gen ? _g[i] : Infinity);
    const setG = (i, v) => {
        _g[i] = v;
        _stamp[i] = gen;
    };
    const heap = [start];
    setG(start, 0);
    _from[start] = -1; // stamped cells carry a parent for THIS generation; the root has none
    _f[start] = havKm(cellLng(start % SEA_W), cellLat((start / SEA_W) | 0), gLng, gLat);
    const up = (i) => {
        while (i > 0) {
            const p = (i - 1) >> 1;
            if (_f[heap[p]] <= _f[heap[i]]) break;
            [heap[p], heap[i]] = [heap[i], heap[p]];
            i = p;
        }
    };
    const down = () => {
        let i = 0;
        for (;;) {
            const l = 2 * i + 1,
                rr = l + 1;
            let m = i;
            if (l < heap.length && _f[heap[l]] < _f[heap[m]]) m = l;
            if (rr < heap.length && _f[heap[rr]] < _f[heap[m]]) m = rr;
            if (m === i) break;
            [heap[m], heap[i]] = [heap[i], heap[m]];
            i = m;
        }
    };
    let found = false;
    while (heap.length) {
        const cur = heap[0];
        if (cur === goal) {
            found = true;
            break;
        }
        const last = heap.pop();
        if (heap.length) {
            heap[0] = last;
            down();
        }
        if (_doneStamp[cur] === gen) continue; // stale duplicate entry
        _doneStamp[cur] = gen;
        const r = (cur / SEA_W) | 0,
            c = cur % SEA_W;
        const lng = cellLng(c),
            lat = cellLat(r);
        for (const [dr, dc] of DIRS) {
            const nr = r + dr;
            if (nr < 0 || nr >= SEA_H) continue;
            const nc = (((c + dc) % SEA_W) + SEA_W) % SEA_W;
            if (!ok(nr, nc)) continue;
            // No slipping diagonally between two touching blocked corners.
            if (dr && dc && !ok(r, nc) && !ok(nr, c)) continue;
            const ni = nr * SEA_W + nc;
            const ng = getG(cur) + havKm(lng, lat, cellLng(nc), cellLat(nr)) + (cellCost ? cellCost(nr, nc) : 0);
            if (ng >= getG(ni)) continue;
            setG(ni, ng);
            _from[ni] = cur;
            _f[ni] = ng + havKm(cellLng(nc), cellLat(nr), gLng, gLat);
            heap.push(ni);
            up(heap.length - 1);
        }
    }
    if (!found) return null;

    const cells = [];
    for (let i = goal; i >= 0; i = _stamp[i] === gen ? _from[i] : -1) cells.push(i);
    cells.reverse();
    const pts = cells.map((i) => [cellLng(i % SEA_W), cellLat((i / SEA_W) | 0)]);
    pts[pts.length - 1] = [endLng, endLat];

    // Greedy string-pull: from each kept point, jump to the farthest later point
    // still on clear terrain. First hop starts at the unit itself.
    const route = [];
    let curPt = [aLng, aLat],
        i = 0;
    while (i < pts.length - 1) {
        let j = pts.length - 1;
        while (j > i + 1 && !clear(curPt[0], curPt[1], pts[j][0], pts[j][1])) j--;
        curPt = pts[j];
        route.push({lng: wrapLng(curPt[0]), lat: curPt[1]});
        i = j;
    }
    if (!route.length || route[route.length - 1].lng !== wrapLng(endLng) || route[route.length - 1].lat !== endLat) {
        route.push({lng: wrapLng(endLng), lat: endLat});
    }
    return route;
}

// A small cost near other ships so routes go around groups. It never blocks, so a ship
// can still sail into a group on purpose.
const SHIP_COST = 22,
    SHIP_COST_ADJ = 9;

// Build a per-cell berth-cost map from the positions to keep clear of. Overlapping
// berths take the max rather than stacking, so a dense cluster stays a gentle nudge.
function berthCosts(avoid) {
    if (!avoid?.length) return null;
    const m = new Map();
    const bump = (r, c, km) => {
        const i = r * SEA_W + c;
        if ((m.get(i) || 0) < km) m.set(i, km);
    };
    for (const p of avoid) {
        const r0 = rowOf(p.lat),
            c0 = colOf(p.lng);
        bump(r0, c0, SHIP_COST);
        for (const [dr, dc] of DIRS) {
            const nr = r0 + dr;
            if (nr < 0 || nr >= SEA_H) continue;
            bump(nr, (((c0 + dc) % SEA_W) + SEA_W) % SEA_W, SHIP_COST_ADJ);
        }
    }
    return m;
}

// A straight line must stay on water, off the shore and clear of ships, so smoothing
// doesn't undo the path's distance from the coast and other ships.
function seaClear(l1, la1, l2, la2, berths) {
    let dLng = wrapLng(l2 - l1);
    const dLat = la2 - la1;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dLng), Math.abs(dLat)) / (STEP / 2)));
    for (let i = 0; i <= n; i++) {
        const lng = wrapLng(l1 + (dLng * i) / n),
            lat = la1 + (dLat * i) / n;
        const r = rowOf(lat),
            c = colOf(lng);
        if (!seaCell(r, c) || coastBandAt(r, c) === 1) return false;
        if (berths && berths.has(r * SEA_W + c)) return false;
    }
    return true;
}

// Ships prefer to keep off the coast and away from `opts.avoid`, but will pass close
// when there is no other way.
export function seaRoute(aLng, aLat, bLng, bLat, opts) {
    const berths = berthCosts(opts?.avoid);
    const cellCost = berths ? (r, c) => coastCostAt(r, c) + (berths.get(r * SEA_W + c) || 0) : coastCostAt;
    return gridRoute(aLng, aLat, bLng, bLat, seaCell, {
        cellCost,
        components: seaComponents,
        clear: (l1, la1, l2, la2) => seaClear(l1, la1, l2, la2, berths),
    });
}

// Ground routing over land — armies path around oceans (and cross non-navigable
// inland water, which the mask reads as terrain).
export function landRoute(aLng, aLat, bLng, bLat) {
    return gridRoute(aLng, aLat, bLng, bLat, landCell, {components: landComponents});
}
