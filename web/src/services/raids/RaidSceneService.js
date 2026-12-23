// Runs the playable raid on a canvas: loads the map, takes taps, steps the raid and draws it.
// It knows nothing about React; it reports each change through `onChange`.
import {geoDest, haversine} from "@game/utils/geo/GeodesicUtility.js";
import theater from "../../constants/maps/TheaterMap.json";
import world from "../../constants/maps/WorldMap.json";
import {RAID, RAID_BATTERIES} from "../../constants/raids/RaidConstants.js";
import {createRaid, isRaidOver, placeBattery, raidScore, stepRaid} from "../../models/raids/Raid.js";
import {createCamera} from "../../utils/globe/GlobeCameraUtility.js";
import {isInside, nearestShore, readOutlines} from "../../utils/globe/CoastlineUtility.js";
import {paintGlobe} from "../../utils/globe/GlobePaintUtility.js";
import {placeToken} from "../../utils/raids/TokenLayoutUtility.js";
import {
    buildDome,
    CITY_RADIUS,
    drawApproaches,
    drawCity,
    drawDome,
    drawEffect,
    drawInterceptor,
    drawLeader,
    drawMissile,
    drawToken,
    EFFECT_SECONDS,
    TOKEN_RADIUS,
} from "../../utils/raids/RaidPaintUtility.js";

const OWN = "USA";
const STEP = 1 / 60;
const RISE_SECONDS = 0.4;
const LAUNCH_DELAY = 0.7;
// A tap this close to the shore counts as the shore.
const SHORE_KM = 170;
// The box TheaterMap.json was trimmed to: west, south, east, north.
const THEATER_BOX = [-130, 12, -48, 84];
const VIEW = {lng: -77, lat: 33.5, distanceKm: 4600, pitch: 38, bearing: 0};

// What the demonstration plays: a seed for the raid and where its batteries go. The first one
// opens part way through, on the moment the still picture shows.
export const DEMOS = [
    {seed: 512, at: {battery: [-75.4, 42.3], patriot: [-81.4, 28.4], thaad: [-78.4, 37.6]}},
    {seed: 78, at: {battery: [-78.9, 35.2], patriot: [-75.6, 40.6], thaad: [-81.6, 32.6]}},
];
const STILL_AT = 8.52;
const DEMO_REST = 4;
// From this width the page lies over the map instead of around it.
const WIDE = 1024;

const TYPES = RAID_BATTERIES.map((b) => b.type);

function loadIcon(name) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            // The icon files are one color, so they are tinted white once and kept.
            const c = document.createElement("canvas");
            c.width = c.height = 96;
            const g = c.getContext("2d");
            g.drawImage(img, 0, 0, 96, 96);
            g.globalCompositeOperation = "source-in";
            g.fillStyle = "#ffffff";
            g.fillRect(0, 0, 96, 96);
            resolve(c);
        };
        img.onerror = () => resolve(null);
        img.src = `/icons/${name}.svg`;
    });
}

// `safeArea(width, height)` returns the rectangle of the canvas that nothing covers.
export async function createRaidScene({canvas, safeArea, calm, onChange}) {
    const ctx = canvas.getContext("2d");
    const own = readOutlines(theater);
    const homeland = own.find((n) => n.iso === OWN).rings;
    const near = new Set(own.map((n) => n.iso));
    const nations = [
        ...readOutlines(world).filter((n) => !near.has(n.iso)),
        ...own.map((n) => ({...n, cut: THEATER_BOX})),
    ];
    const icons = {};
    await Promise.all(RAID_BATTERIES.map(async (b) => (icons[b.type] = await loadIcon(b.icon))));

    const camera = createCamera(VIEW);
    const base = document.createElement("canvas");
    let size = {w: 0, h: 0, dpr: 1, k: 1};

    let raid = createRaid(1);
    let phase = "planning";
    let demo = -1;
    let selected = TYPES[0];
    let ghost = null;
    let clock = 0;
    let owed = 0;
    let effects = [];
    let domes = new Map();
    let spots = new Map();
    let names = [];
    let timers = [];
    let frame = 0;
    let last = 0;
    let onScreen = true;
    let dirty = true;
    let note = null;
    let paused = false;

    const placedTypes = () => raid.batteries.map((b) => b.type);
    const nextFree = () => TYPES.find((t) => !placedTypes().includes(t)) || null;

    function report() {
        dirty = true;
        const score = raidScore(raid);
        onChange({
            phase,
            demo: demo >= 0,
            selected: phase === "planning" ? selected : null,
            note,
            score,
            held: score.fallen.length <= RAID.mayLose,
            batteries: raid.batteries.map((b) => ({
                type: b.type,
                shots: b.shots,
                kills: b.kills,
                near: nearestCity(b.lng, b.lat).label,
            })),
            cities: raid.cities.map((c) => {
                const [x, y] = camera.project(c.lng, c.lat);
                return {id: c.id, label: c.label, x, y, inbound: c.inbound, share: c.hp / c.maxHP};
            }),
        });
    }

    function nearestCity(lng, lat) {
        return raid.cities.reduce((best, c) =>
            haversine(lng, lat, c.lng, c.lat) < haversine(lng, lat, best.lng, best.lat) ? c : best,
        );
    }

    // Seconds of raid time after which `run` fires, so a hidden page holds everything.
    function after(seconds, run) {
        timers.push({at: clock + seconds, run});
    }

    function newRaid(seed) {
        raid = createRaid(seed);
        phase = "planning";
        effects = [];
        domes = new Map();
        spots = new Map();
        timers = [];
        ghost = null;
        note = null;
        owed = 0;
        selected = TYPES[0];
    }

    // On own soil, and where its token fits beside it.
    function canStand(lng, lat) {
        return isInside(homeland, lng, lat) && (!size.w || spotFor(lng, lat, raid.batteries.map(spotOf)).isTidy);
    }

    function put(type, lng, lat) {
        const battery = placeBattery(raid, type, lng, lat, canStand);
        battery.born = calm ? -10 : clock;
        ghost = null;
        note = null;
        selected = nextFree();
        if (!selected) after(LAUNCH_DELAY, launch);
        return battery;
    }

    function launch() {
        if (phase !== "planning" || !raid.batteries.length) return;
        phase = "flying";
        ghost = null;
        report();
    }

    function finish() {
        phase = "done";
        if (demo >= 0) after(DEMO_REST, () => playDemo((demo + 1) % DEMOS.length));
        report();
    }

    function playDemo(index, skipTo = 0) {
        newRaid(DEMOS[index].seed);
        demo = index;
        selected = null;
        TYPES.forEach((type, i) => {
            const at = DEMOS[index].at[type];
            if (skipTo) put(type, ...at).born = clock - 10;
            else after(0.9 + i * 0.9, () => (put(type, ...at), report()));
        });
        if (skipTo) {
            timers = [];
            launch();
            for (let t = 0; t < skipTo; t += STEP) step(STEP);
        }
        report();
    }

    // The visitor has touched something, so the demonstration gives way to a fresh raid.
    function takeOver(keep) {
        if (demo < 0) return false;
        paused = false;
        newRaid((Math.random() * 1e9) | 0);
        demo = -1;
        if (keep) selected = keep;
        return true;
    }

    // Where a battery meant for this spot ends up: on own soil, or the shore beside it.
    function siteAt(lng, lat) {
        if (isInside(homeland, lng, lat)) return [lng, lat];
        const shore = nearestShore(homeland, lng, lat);
        return shore.km <= SHORE_KM ? shore.at : null;
    }

    function step(dt) {
        clock += dt;
        const due = timers.filter((t) => t.at <= clock);
        if (due.length) {
            timers = timers.filter((t) => t.at > clock);
            due.forEach((t) => t.run());
        }
        if (phase !== "flying") return;
        const flights = raid.interceptors.slice();
        stepRaid(raid, dt);
        for (const it of flights) if (it.done) effects.push({type: "trail", trail: it.trail, born: clock});
        if (raid.events.length) {
            for (const e of raid.events) effects.push({...e, born: clock, seed: Math.abs(e.lng * 7 + e.lat * 3) % 97});
            raid.events = [];
            report();
        }
        effects = effects.filter((fx) => clock - fx.born < EFFECT_SECONDS[fx.type]);
        if (isRaidOver(raid) && !timers.length && !effects.length) finish();
    }

    function domeOf(battery) {
        const rise = Math.min(1, (clock - battery.born) / RISE_SECONDS);
        const kept = domes.get(battery.id);
        if (kept?.rise === rise) return kept.dome;
        const dome = buildDome(camera, battery, 1 - (1 - rise) ** 3 || 0.01);
        domes.set(battery.id, {rise, dome});
        return dome;
    }

    // Room for each city's name and its marks, which sit to the right of the city.
    function measureNames(w) {
        const wide = w >= WIDE;
        ctx.font = `600 ${wide ? 15 : 13}px Saira, sans-serif`;
        names = raid.cities.map((c) => {
            const [x, y] = camera.project(c.lng, c.lat);
            const left = x + (wide ? 18 : 14);
            const marks = 6 + RAID.maxPerCity * 7;
            return {left, right: left + ctx.measureText(c.label).width + marks, top: y - 8, bottom: y + 8};
        });
    }

    function spotFor(lng, lat, others) {
        const {k, bounds} = size;
        const r = TOKEN_RADIUS * k;
        const [x, y] = camera.project(lng, lat);
        return placeToken(x, y, r, {
            circles: [
                ...raid.cities.map((c) => {
                    const [cx, cy] = camera.project(c.lng, c.lat);
                    return {x: cx, y: cy, r: CITY_RADIUS * k};
                }),
                ...others.map(([ox, oy]) => ({x: ox, y: oy, r})),
            ],
            boxes: names,
            bounds,
        });
    }

    // Kept once found, so a token never moves when another is put down.
    function spotOf(battery) {
        if (!spots.has(battery.id)) {
            const others = raid.batteries.filter((b) => spots.has(b.id)).map((b) => spots.get(b.id));
            spots.set(battery.id, spotFor(battery.lng, battery.lat, others).at);
        }
        return spots.get(battery.id);
    }

    function draw() {
        const {dpr, k} = size;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(base, 0, 0);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        for (const b of raid.batteries) {
            drawDome(ctx, domeOf(b), k, {hot: b.reload - b.cooldown < 0.35 && b.shots ? 1 : 0});
        }
        const hover = ghost && {
            ...RAID_BATTERIES.find((b) => b.type === ghost.type),
            lng: ghost.at[0],
            lat: ghost.at[1],
        };
        if (hover) drawDome(ctx, buildDome(camera, hover), k, {ghost: true});
        for (const b of raid.batteries) drawLeader(ctx, camera.project(b.lng, b.lat), spotOf(b), k);
        const hoverSpot = hover && spotFor(hover.lng, hover.lat, raid.batteries.map(spotOf)).at;
        if (hover) drawLeader(ctx, camera.project(hover.lng, hover.lat), hoverSpot, k);
        if (phase === "flying" || (phase === "planning" && demo < 0)) {
            drawApproaches(ctx, camera, raid, k, phase === "flying", names);
        }
        // Over the domes and lines, so a city's damage always shows.
        for (const c of raid.cities) {
            const [x, y] = camera.project(c.lng, c.lat);
            drawCity(ctx, x, y, c.hp / c.maxHP, k);
        }
        for (const b of raid.batteries) {
            const [x, y] = spotOf(b);
            const drop = Math.max(0, 1 - (clock - b.born) / 0.25) * 26 * k;
            drawToken(ctx, x, y, icons[b.type], k, {ready: 1 - b.cooldown / b.reload, drop});
        }
        if (hover) drawToken(ctx, ...hoverSpot, icons[hover.type], k, {ghost: true});
        for (const m of raid.missiles) if (m.state === "flying") drawMissile(ctx, camera, m, k);
        for (const it of raid.interceptors) drawInterceptor(ctx, camera, it, k);
        for (const fx of effects) drawEffect(ctx, camera, fx, clock - fx.born, k);
    }

    const moving = () =>
        !paused &&
        (phase === "flying" ||
            timers.length > 0 ||
            effects.length > 0 ||
            raid.batteries.some((b) => clock - b.born < RISE_SECONDS + 0.1));

    function tick(now) {
        frame = 0;
        if (!onScreen) return;
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        if (moving()) {
            owed += dt;
            while (owed >= STEP) {
                step(STEP);
                owed -= STEP;
            }
            dirty = true;
        }
        if (dirty) {
            dirty = false;
            draw();
        }
        frame = requestAnimationFrame(tick);
    }

    function wake() {
        if (frame || !onScreen) return;
        last = performance.now();
        frame = requestAnimationFrame(tick);
    }

    function resize() {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (!w || !h) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (w === size.w && h === size.h && dpr === size.dpr) return;
        const open = safeArea(w, h);
        // Tokens shrink with the map on a short screen, so they don't cover the cities.
        size = {
            w,
            h,
            dpr,
            k: w < 640 ? 0.8 : Math.min(1.15, Math.max(0.8, open.height / 430)),
            bounds: {left: 0, right: w, top: w < WIDE ? 0 : 64, bottom: w < WIDE ? h : open.y + open.height + 14},
        };
        canvas.width = base.width = Math.round(w * dpr);
        canvas.height = base.height = Math.round(h * dpr);
        camera.frame(
            raid.cities.map((c) => [c.lng, c.lat, 0]),
            open,
        );
        measureNames(w);
        const g = base.getContext("2d");
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        paintGlobe(g, camera, {
            nations,
            ownIso: OWN,
            width: w,
            height: h,
            weight: w < 640 ? 0.75 : 1,
        });
        domes = new Map();
        spots = new Map();
        // Setting a canvas's size clears it, so it is drawn again before the browser paints.
        draw();
        report();
    }

    const watcher = new ResizeObserver(resize);
    watcher.observe(canvas);
    const sight = new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        wake();
    });
    sight.observe(canvas);
    resize();
    wake();

    return {
        // Shows the demonstration on the still picture's own moment, then lets it move.
        startDemo(holdMs) {
            playDemo(0, STILL_AT);
            paused = true;
            setTimeout(() => {
                paused = false;
            }, holdMs);
        },
        // Clears the board for the visitor, from a demonstration or a finished raid.
        restart() {
            paused = false;
            newRaid((Math.random() * 1e9) | 0);
            demo = -1;
            report();
        },
        select(type) {
            if (phase === "done") newRaid((Math.random() * 1e9) | 0);
            takeOver(type);
            if (phase !== "planning") return;
            // Choosing a battery that is already down picks it up again.
            raid.batteries = raid.batteries.filter((b) => b.type !== type);
            spots = new Map();
            timers = [];
            selected = type;
            note = null;
            report();
        },
        launch,
        hover(x, y) {
            if (demo >= 0 || phase !== "planning" || !selected) return;
            const spot = camera.unproject(x, y);
            const at = spot && siteAt(...spot);
            ghost = at ? {type: selected, at} : null;
            dirty = true;
        },
        leave() {
            ghost = null;
            dirty = true;
        },
        tap(x, y) {
            takeOver();
            if (phase !== "planning" || !selected) return report();
            const spot = camera.unproject(x, y);
            const at = spot && siteAt(...spot);
            if (at) put(selected, ...at);
            else note = "Batteries need home soil. Tap the blue coast.";
            report();
        },
        placeNear(cityId) {
            takeOver();
            if (phase !== "planning" || !selected) return report();
            const city = raid.cities.find((c) => c.id === cityId);
            put(selected, ...geoDest(city.lng, city.lat, 46, 290));
            report();
        },
        destroy() {
            cancelAnimationFrame(frame);
            watcher.disconnect();
            sight.disconnect();
        },
    };
}
