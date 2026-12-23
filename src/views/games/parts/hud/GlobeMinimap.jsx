import {useEffect, useMemo, useRef} from "react";
import {toGid3} from "../../../../constants/countries/ISO3Constants.js";
import {TEAM_COLOR} from "../../../../constants/maps/TeamColorConstants.js";
import {useLatestRef} from "../../../../hooks/lifecycle/useLatestRef.js";
import {
    createMinimapSurface,
    fromMinimap,
    minimapColors,
    toMinimap,
} from "../../../../utils/maps/MinimapPaintUtility.js";
import {standingKey} from "../../../../utils/maps/PoliticalTintUtility.js";
import {safeMap} from "../../../../utils/maps/SafeMapUtility.js";

const PX = 168; // on screen
const DENSITY = 2;
const REDRAW_MS = 100;
const RAD = Math.PI / 180;

// How far the map shows from its center along one axis, as a share of the small globe's radius.
function reach(map, px) {
    const r = map.transform.worldSize / (2 * Math.PI) / Math.cos(map.getCenter().lat * RAD);
    return Math.min(1, Math.sin(Math.min(Math.PI / 2, px / 2 / r)));
}

// The whole earth, bottom left: whose land is whose, units and missiles, and a frame around what the map shows.
// It redraws when the map does, ten times a second at most. Clicking it flies there.
export default function GlobeMinimap({map, world, mySlot, units, projectiles, conquered, teamColor}) {
    const canvasRef = useRef(null);
    const sig = world.nations.reduce(
        (s, n) =>
            `${s}${n.active === false ? 0 : 1}${n.wipedOut ? 1 : 0}${
                world.nations.find((x) => x.slot === mySlot)?.relations?.[n.slot]?.[0] ?? "-"
            }`,
        "",
    );
    const colors = useMemo(() => {
        const me = world.nations.find((n) => n.slot === mySlot);
        const standing = new Map();
        for (const n of world.nations) {
            const gid = toGid3(n.iso);
            if (gid) standing.set(gid, standingKey(n, mySlot, me));
        }
        for (const [gid, owner] of conquered || []) if (standing.has(owner)) standing.set(gid, standing.get(owner));
        return minimapColors(standing);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the world changes in place; sig follows it
    }, [sig, mySlot, conquered]);
    const live = useLatestRef({units, projectiles, colors, teamColor});

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!map || !canvas) return undefined;
        const ctx = canvas.getContext("2d");
        const surface = createMinimapSurface();
        const r = (PX * DENSITY) / 2;
        let last = 0;
        const draw = () =>
            safeMap(map, () => {
                const now = performance.now();
                last = now;
                const {lng, lat} = map.getCenter();
                const d = live.current;
                surface.paint(lng, lat, d.colors);
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.clearRect(0, 0, r * 2, r * 2);
                ctx.save();
                ctx.beginPath();
                ctx.arc(r, r, r - 1, 0, Math.PI * 2);
                ctx.clip();
                ctx.drawImage(surface.canvas, 0, 0, r * 2, r * 2);
                const dot = (o, color, size) => {
                    const p = toMinimap(o.lng, o.lat, lng, lat);
                    if (!p) return;
                    ctx.fillStyle = color;
                    ctx.fillRect(r + p[0] * r - size / 2, r + p[1] * r - size / 2, size, size);
                };
                for (const u of d.units) dot(u, d.teamColor(u.slot), 5);
                for (const p of d.projectiles) dot(p, p.slot === mySlot ? "#ffffff" : TEAM_COLOR.war, 7);
                const box = map.getContainer();
                const w = reach(map, box.clientWidth) * r;
                const h = reach(map, box.clientHeight) * r;
                if (w < r * 0.96 || h < r * 0.96) {
                    ctx.strokeStyle = "#ffffff";
                    ctx.lineWidth = 3;
                    ctx.strokeRect(r - w, r - h, w * 2, h * 2);
                }
                ctx.restore();
            });
        const onRender = () => {
            if (performance.now() - last >= REDRAW_MS) draw();
        };
        draw();
        map.on("render", onRender);
        map.on("moveend", draw);
        return () => {
            safeMap(map, (m) => {
                m.off("render", onRender);
                m.off("moveend", draw);
            });
        };
    }, [map, mySlot, live]);

    const fly = (e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - box.left) / box.width) * 2 - 1;
        const y = ((e.clientY - box.top) / box.height) * 2 - 1;
        safeMap(map, (m) => {
            const {lng, lat} = m.getCenter();
            const to = fromMinimap(x, y, lng, lat);
            if (to) m.easeTo({center: to, duration: 600});
        });
    };

    return (
        <canvas
            ref={canvasRef}
            width={PX * DENSITY}
            height={PX * DENSITY}
            className="block w-[168px] h-[168px] rounded-full cursor-pointer pointer-events-auto shadow-[0_0_0_2px_#0c0f14,0_0_0_4px_var(--line-2)]"
            onClick={fly}
            role="img"
            aria-label="Globe overview"
        />
    );
}
