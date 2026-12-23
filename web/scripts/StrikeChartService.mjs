// Draws the home page's chart data from the game's own geography: nations, borders, depth contours and cities, already
// projected around the target, as SVG paths in whole kilometers. Run it again only when the target or the map changes:
//   node scripts/StrikeChartService.mjs
import {readFile, writeFile} from "node:fs/promises";
import {dirname, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {azimuthal} from "../src/utils/charts/AzimuthalUtility.js";
import {TARGET} from "../src/constants/strikes/StrikeSiteConstants.js";

const here = dirname(fileURLToPath(import.meta.url));
const read = async (path) => JSON.parse(await readFile(resolve(here, path), "utf8"));

// The widest view any screen gets, in kilometers from the target.
const VIEW = {left: -9000, right: 8000, top: -11800, bottom: 3600};
const project = azimuthal(...TARGET.at);

// Fine near the target, where the camera closes in, and coarse beyond it.
const toleranceAt = ([x, y]) => {
    const km = Math.hypot(x, y);
    return km < 2600 ? 3 : km < 6000 ? 9 : 14;
};

const ringsOf = (geometry) =>
    geometry.type === "Polygon"
        ? geometry.coordinates
        : geometry.type === "MultiPolygon"
          ? geometry.coordinates.flat()
          : [];

const keyOf = ([lng, lat]) => `${lng},${lat}`;

// The same meridian from both sides, so the date line does not show as a coast.
const wrap = ([lng, lat]) => {
    if (Math.abs(Math.abs(lng) - 180) < 0.01) return [180, lat];
    return [lng < -180 ? lng + 360 : lng, lat];
};

// Joins loose edges end to end. Lines stop where three or more meet, so two nations sharing a border get the same line.
function chain(edges) {
    const at = new Map();
    edges.forEach((edge, i) => {
        for (const end of [edge.a, edge.b]) {
            if (!at.has(end)) at.set(end, []);
            at.get(end).push(i);
        }
    });
    const used = new Uint8Array(edges.length);
    const walk = (start, first) => {
        const line = [start];
        let node = start;
        let i = first;
        while (i !== undefined) {
            used[i] = 1;
            node = edges[i].a === node ? edges[i].b : edges[i].a;
            line.push(node);
            const next = at.get(node);
            i = next.length === 2 ? next.find((n) => !used[n]) : undefined;
        }
        return line;
    };
    const lines = [];
    for (const [node, list] of at) if (list.length !== 2) for (const i of list) if (!used[i]) lines.push(walk(node, i));
    edges.forEach((edge, i) => {
        if (!used[i]) lines.push(walk(edge.a, i));
    });
    return lines.map(trace);
}

// A straight edge on the map file is a curve on this chart, so a long one is projected in short steps.
const LONG_DEG = 0.75;
function trace(keys) {
    const places = keys.map((key) => key.split(",").map(Number));
    const points = [project(...places[0])];
    for (let i = 1; i < places.length; i += 1) {
        const [ax, ay] = places[i - 1];
        const by = places[i][1];
        const bx = places[i][0] + Math.round((ax - places[i][0]) / 360) * 360;
        const parts = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / LONG_DEG));
        for (let n = 1; n <= parts; n += 1)
            points.push(project(ax + ((bx - ax) * n) / parts, ay + ((by - ay) * n) / parts));
    }
    return points;
}

// Douglas-Peucker without recursion.
function simplify(points) {
    if (points.length < 3) return points;
    const keep = new Uint8Array(points.length);
    keep[0] = keep[points.length - 1] = 1;
    const stack = [[0, points.length - 1]];
    while (stack.length) {
        const [from, to] = stack.pop();
        const [ax, ay] = points[from];
        const [bx, by] = points[to];
        const dx = bx - ax;
        const dy = by - ay;
        const length = Math.hypot(dx, dy);
        let far = 0;
        let index = -1;
        for (let i = from + 1; i < to; i += 1) {
            const [px, py] = points[i];
            const off = length ? Math.abs(dy * (px - ax) - dx * (py - ay)) / length : Math.hypot(px - ax, py - ay);
            const over = off / toleranceAt(points[i]);
            if (over > far) {
                far = over;
                index = i;
            }
        }
        if (far > 1) {
            keep[index] = 1;
            stack.push([from, index], [index, to]);
        }
    }
    return points.filter((_, i) => keep[i]);
}

const inReach = (points) => points.some(([x, y]) => x > VIEW.left && x < VIEW.right && y > VIEW.top && y < VIEW.bottom);

function pathOf(points, close) {
    let px = Math.round(points[0][0]);
    let py = Math.round(points[0][1]);
    let d = `M${px} ${py}l`;
    const steps = [];
    for (const point of points.slice(1)) {
        const x = Math.round(point[0]);
        const y = Math.round(point[1]);
        if (x === px && y === py) continue;
        steps.push(`${x - px} ${y - py}`);
        px = x;
        py = y;
    }
    if (steps.length < (close ? 2 : 1)) return "";
    d += steps.join(" ").replaceAll(" -", "-");
    return close ? `${d}z` : d;
}

const sizeOf = (points) => {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
};

const GROUPS = {USA: "home", CAN: "ally", RUS: "rival"};
const seed = await read("../../public/assets/regions-seed.geojson");
const provinces = seed.features.map(({geometry, properties}) => {
    const rings = ringsOf(geometry).map((raw) => raw.map(wrap));
    const lngs = rings.flat().map((p) => p[0]);
    const lats = rings.flat().map((p) => p[1]);
    return {
        nation: properties.gid0,
        rings,
        box: [min(lngs), min(lats), max(lngs), max(lats)],
    };
});

// Two provinces can draw one straight border with different points along it. Each long edge takes on its neighbors'
// points, so both sides end up the same and cancel out.
const KNIT_DEG = 0.012;
const corners = new Map();
for (const {rings} of provinces)
    for (const ring of rings)
        for (const point of ring) {
            const key = point.map(Math.floor).join();
            if (!corners.has(key)) corners.set(key, new Map());
            corners.get(key).set(keyOf(point), point);
        }

function knit(from, to) {
    const [ax, ay] = from;
    const [dx, dy] = [to[0] - ax, to[1] - ay];
    const length = Math.hypot(dx, dy);
    if (length < 0.08 || length > 60) return [to];
    const found = [];
    for (let x = Math.floor(Math.min(ax, to[0]) - KNIT_DEG); x <= Math.max(ax, to[0]) + KNIT_DEG; x += 1)
        for (let y = Math.floor(Math.min(ay, to[1]) - KNIT_DEG); y <= Math.max(ay, to[1]) + KNIT_DEG; y += 1)
            for (const point of corners.get(`${x},${y}`)?.values() || []) {
                const along = ((point[0] - ax) * dx + (point[1] - ay) * dy) / length;
                const off = Math.abs((point[0] - ax) * dy - (point[1] - ay) * dx) / length;
                if (off < KNIT_DEG && along > 0.002 && along < length - 0.002) found.push([along, point]);
            }
    return [...found.sort((a, b) => a[0] - b[0]).map(([, point]) => point), to];
}

for (const province of provinces)
    province.rings = province.rings.map((ring) => ring.flatMap((point, i) => (i ? knit(ring[i - 1], point) : [point])));

function min(list) {
    return list.reduce((low, n) => (n < low ? n : low), Infinity);
}

function max(list) {
    return list.reduce((high, n) => (n > high ? n : high), -Infinity);
}

// Provinces by whole-degree cell, so finding the one at a point does not scan all of them.
const cells = new Map();
for (const province of provinces) {
    const [west, south, east, north] = province.box.map(Math.floor);
    if (east - west > 180) continue;
    for (let x = west; x <= east; x += 1)
        for (let y = south; y <= north; y += 1) {
            const key = `${x},${y}`;
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push(province);
        }
}

// A province's edges by tenth of a degree of latitude, since a point only needs the edges level with it.
const bandAt = (lat) => Math.floor(lat * 10);
function bandsOf(province) {
    if (province.bands) return province.bands;
    province.bands = new Map();
    for (const ring of province.rings)
        for (let i = 1; i < ring.length; i += 1) {
            const edge = [...ring[i - 1], ...ring[i]];
            const [low, high] = [edge[1], edge[3]].sort((a, b) => a - b).map(bandAt);
            for (let band = low; band <= high; band += 1) {
                if (!province.bands.has(band)) province.bands.set(band, []);
                province.bands.get(band).push(edge);
            }
        }
    return province.bands;
}

function nationAt(lng, lat) {
    for (const province of cells.get(`${Math.floor(lng)},${Math.floor(lat)}`) || []) {
        let inside = false;
        for (const [ax, ay, bx, by] of bandsOf(province).get(bandAt(lat)) || [])
            if (ay > lat !== by > lat && lng < ((bx - ax) * (lat - ay)) / (by - ay) + ax) inside = !inside;
        if (inside) return province.nation;
    }
    return null;
}

// Who is on each side of an edge. Neighbors do not always share the same points along a straight border, so an edge
// only one province has is looked up on the ground.
const SIDE_DEG = 0.03;
function sidesOf({a, b, owners}) {
    if (owners.length > 1) return owners;
    const [ax, ay] = a.split(",").map(Number);
    const [bx, by] = b.split(",").map(Number);
    const length = Math.hypot(bx - ax, by - ay);
    const nx = (-(by - ay) / length) * SIDE_DEG;
    const ny = ((bx - ax) / length) * SIDE_DEG;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    return [nationAt(mx + nx, my + ny), nationAt(mx - nx, my - ny)];
}

const edges = new Map();
for (const {rings, nation} of provinces) {
    for (const ring of rings) {
        for (let i = 1; i < ring.length; i += 1) {
            const a = keyOf(ring[i - 1]);
            const b = keyOf(ring[i]);
            if (a === b || (Math.abs(ring[i][0]) === 180 && Math.abs(ring[i - 1][0]) === 180)) continue;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            const edge = edges.get(key);
            if (edge) edge.owners.push(nation);
            else edges.set(key, {a, b, owners: [nation]});
        }
    }
}
const drawn = {borders: [], states: []};
for (const edge of edges.values()) {
    if (!inReach([project(...edge.a.split(",").map(Number))])) continue;
    const [one, two] = sidesOf(edge);
    if (!one || !two) continue;
    if (one !== two && !GROUPS[one] && !GROUPS[two]) drawn.borders.push(edge);
    else if (one === "USA" && two === "USA") drawn.states.push(edge);
}
const lines = (list, minKm) =>
    chain(list)
        .map(simplify)
        .filter((points) => sizeOf(points) >= (Math.hypot(...points[0]) < 2600 ? minKm : minKm * 4))
        .map((points) => pathOf(points, false))
        .join("");

// The outline of every province in a group with the shared edges taken out. What is left always closes.
function outline(nations) {
    const loose = new Map();
    for (const {nation, rings} of provinces) {
        if (!nations(nation)) continue;
        for (const ring of rings) {
            const points = ring.map(([lng, lat]) => project(lng, lat));
            if (!inReach(points) || points.some(([x, y]) => Math.hypot(x, y) > 17500)) continue;
            for (let i = 1; i < ring.length; i += 1) {
                const a = keyOf(ring[i - 1]);
                const b = keyOf(ring[i]);
                if (a === b) continue;
                const key = a < b ? `${a}|${b}` : `${b}|${a}`;
                if (loose.has(key)) loose.delete(key);
                else loose.set(key, {a, b});
            }
        }
    }
    const list = [...loose.values()];
    const at = new Map();
    list.forEach((edge, i) => {
        for (const end of [edge.a, edge.b]) {
            if (!at.has(end)) at.set(end, []);
            at.get(end).push(i);
        }
    });
    const used = new Uint8Array(list.length);
    const loops = [];
    list.forEach((edge, first) => {
        if (used[first]) return;
        used[first] = 1;
        const loop = [edge.a, edge.b];
        let node = edge.b;
        while (node !== edge.a) {
            const i = at.get(node).find((n) => !used[n]);
            if (i === undefined) break;
            used[i] = 1;
            node = list[i].a === node ? list[i].b : list[i].a;
            loop.push(node);
        }
        loops.push(trace(loop));
    });
    return loops
        .map(simplifyLoop)
        .filter((points) => areaOf(points) > (Math.hypot(...points[0]) < 2600 ? 120 : 2500))
        .map((points) => pathOf(points, true))
        .join("");
}

// A loop starts and ends on the same point, so it is cut at the far side and each half thinned.
function simplifyLoop(points) {
    const half = points.length >> 1;
    return [...simplify(points.slice(0, half + 1)), ...simplify(points.slice(half)).slice(1)];
}

function areaOf(points) {
    let sum = 0;
    for (let i = 1; i < points.length; i += 1) sum += points[i - 1][0] * points[i][1] - points[i][0] * points[i - 1][1];
    return Math.abs(sum) / 2;
}

const fills = {
    home: outline((nation) => GROUPS[nation] === "home"),
    ally: outline((nation) => GROUPS[nation] === "ally"),
    rival: outline((nation) => GROUPS[nation] === "rival"),
    neutral: outline((nation) => !GROUPS[nation]),
};

// The sea floor file is cut into tiles, and a cut shows as one long straight edge, so contours break there.
const CUT_KM = 130;
const sea = await read("../../public/assets/bathymetry.geojson");
const contours = [1, 3].map((depth) => {
    const rings = sea.features
        .filter(({properties}) => properties.depth === depth)
        .flatMap(({geometry}) => ringsOf(geometry));
    const parts = [];
    for (const ring of rings) {
        const points = ring.map(([lng, lat]) => project(lng, lat));
        if (!inReach(points)) continue;
        let part = [points[0]];
        for (let i = 1; i < points.length; i += 1) {
            const long = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]) > CUT_KM;
            const meridian = ring[i][0] === ring[i - 1][0] || ring[i][1] === ring[i - 1][1];
            if (long || meridian) {
                parts.push(part);
                part = [];
            }
            part.push(points[i]);
        }
        parts.push(part);
    }
    return parts
        .filter((points) => points.length > 1 && inReach(points))
        .map(simplify)
        .filter((points) => sizeOf(points) > 260)
        .map((points) => pathOf(points, false))
        .join("");
});

const cities = await read("../../public/data/cities.json");
const dots = Object.fromEntries(
    Object.entries({home: "US", ally: "CA", rival: "RU"}).map(([group, iso]) => [
        group,
        cities[iso].filter((city) => city.n !== TARGET.name).map((city) => project(city.lng, city.lat).map(Math.round)),
    ]),
);

// The chart draws its unit symbols from the same files as the rest of the site.
const symbols = ["reconsat", "radar", "aegis", "thaad", "patriot", "battery", "silo", "hypersonicbty"];
const icons = {};
for (const name of symbols) {
    const svg = await readFile(resolve(here, `../public/icons/${name}.svg`), "utf8");
    icons[name] = / d="([^"]+)"/.exec(svg.replace(/\s+/g, " "))[1].trim();
}

// The map file leaves a sliver open where Chukotka crosses the date line. The page paints this strip over it.
const seam = pathOf(
    [
        [179.5, 65.25],
        [179.5, 68.85],
        [180.5, 68.85],
        [180.5, 65.25],
    ].map(([lng, lat]) => project(lng, lat)),
    true,
);

const chart = {
    fills,
    seam,
    borders: lines(drawn.borders, 10),
    states: lines(drawn.states, 10),
    contours,
    dots,
    icons,
};
const out = resolve(here, "../public/assets/strike-chart.json");
await writeFile(out, JSON.stringify(chart));
console.log(`wrote ${out}`);
