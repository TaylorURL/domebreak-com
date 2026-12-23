// Turns new world events into sounds, toasts and explosions. The effect runs on w.time because the
// world changes in place, which exhaustive-deps can't follow.
/* eslint-disable react-hooks/exhaustive-deps */
import {useEffect, useRef} from "react";
import {FALLOUT, haversine, unitLabel} from "../../models/worlds/World.js";
import {AUDIO_SPATIAL} from "../../constants/games/GameConstants.js";
import {sfx} from "../../services/audio/AudioService.js";
import {clampSym} from "../../utils/math/MathUtility.js";
import {BLASTS, blastSpec, KILL_MARK_MS, WARHEAD_BLASTS} from "../../constants/maps/BlastConstants.js";
import {blastInView, createImpactTracker} from "../../services/maps/ImpactService.js";
import {warmBlastSprites} from "../../services/maps/BlastSpriteService.js";
import {secondsToImpact, sideOfSlot} from "../../utils/strikes/StrikeUtility.js";
import {plural} from "../../utils/formatting/FormatUtility.js";
import {byId} from "../../utils/collections/CollectionUtility.js";

// Explosions clear their own canvas when they finish, so unmounting a little late is never visible.
const LINGER_MS = 80;
const lifeOf = (kind, warhead) => (kind === "kill" ? KILL_MARK_MS : blastSpec(kind, warhead).life) + LINGER_MS;
const LONGEST_MS =
    Math.max(...[...Object.values(BLASTS), ...Object.values(WARHEAD_BLASTS)].map((b) => b.life)) + LINGER_MS;
// Most sounds of one map event type per tick, so a 200-hit salvo can't play 200 booms.
// Normal play never reaches it.
const SFX_PER_TYPE = 4;
const CAPPED_SFX = new Set(["hit", "destroy", "miss", "fizzle", "launch", "mirv"]);

// Drop expired explosions; returns the same array identity when nothing
// expired so the setState it feeds bails out without a re-render.
const pruneExplosions = (list, now) => (list.some((x) => x.until <= now) ? list.filter((x) => x.until > now) : list);

// Where the soonest missile the player can see is headed, and when it lands.
function launchNotice(w, mySlot) {
    let first = null;
    for (const p of w.projectiles) {
        if (p.slot === mySlot || !p.seenBy?.includes(mySlot)) continue;
        const target = byId(w.cities, p.targetId) || byId(w.units, p.targetId);
        const sec = secondsToImpact(p);
        if (target?.slot === mySlot && sec != null && (!first || sec < first.sec)) first = {target, sec};
    }
    if (!first) return "Launch detected. Missile inbound.";
    const sec = Math.ceil(first.sec);
    return `Launch detected. ${first.target.name || unitLabel(first.target.type)} in ${sec} ${plural(sec, "second")}.`;
}

export function useEventEffects({w, mySlot, mapRef, setErr, setExplosions, onGameEnd}) {
    // Seed with whatever the world already carries (loaded saves keep their last
    // 60 events) so mount doesn't replay a backlog of explosions and sounds.
    const seen = useRef(null);
    if (!seen.current) {
        seen.current = new Set(w.events.map((e) => e.id));
        if (w.over) seen.current.add("over");
    }

    const impacts = useRef(null);
    impacts.current ??= createImpactTracker();
    useEffect(() => {
        impacts.current.remember(w);
        const idle = window.requestIdleCallback?.(warmBlastSprites);
        return () => idle != null && window.cancelIdleCallback(idle);
    }, []);

    // Pans and fades a sound by where it lands on screen. Returns undefined for no position (play at full),
    // null when off-screen (stay silent), or {pan, gain}.
    const spatialize = (e) => {
        const m = mapRef.current;
        if (!m || e.lng == null || e.lat == null) return undefined;
        const c = m.getContainer();
        const w = c.clientWidth || 1,
            h = c.clientHeight || 1;
        const p = m.project([e.lng, e.lat]);
        const fx = p.x / w,
            fy = p.y / h; // 0..1 across / down the viewport
        const mgn = AUDIO_SPATIAL.edgeMargin;
        if (fx < -mgn || fx > 1 + mgn || fy < -mgn || fy > 1 + mgn) return null; // off-screen → silent
        const pan = clampSym((fx - 0.5) * 2, 1);
        // Radial distance from viewport centre: 0 at centre, 1 at a corner.
        const r = Math.min(1, Math.hypot((fx - 0.5) * 2, (fy - 0.5) * 2) / Math.SQRT2);
        const gain = Math.max(AUDIO_SPATIAL.minGain, 1 - (1 - AUDIO_SPATIAL.edgeGain) * r);
        return {pan, gain};
    };

    // Map sounds play only on screen, and launches only if the player's sensors saw them. The player's
    // own events play at full; successful intercepts are silent on purpose.
    const eventSound = (e) => {
        const WORLD = {
            miss: "miss",
            fizzle: "fizzle",
            hit: "boom",
            destroy: "destroy",
        };
        if (WORLD[e.type]) {
            const s = spatialize(e);
            if (s === null) return; // has coords but off-screen → stay silent
            return sfx(WORLD[e.type], s); // {pan,gain} on-screen, or undefined (full) if map not ready
        }
        if (e.type === "launch" || e.type === "mirv") {
            if (e.seen && !e.seen.includes(mySlot)) return; // the player's sensors never saw it
            const s = spatialize(e);
            if (s === null) return; // seen, but off-screen → silent
            return sfx(e.type === "mirv" ? "mirv" : "launch", s);
        }
        if (e.type === "detected" && e.slot === mySlot) return sfx("detected");
        if (e.type === "war" && (e.a === mySlot || e.b === mySlot)) return sfx("war");
        if (e.type === "callToArms" && (e.a === mySlot || e.b === mySlot)) return sfx("war");
        if (e.type === "peace" && (e.a === mySlot || e.b === mySlot)) return sfx("peace");
        if ((e.type === "alliance" || e.type === "breakalliance") && (e.a === mySlot || e.b === mySlot))
            return sfx("peace");
        if (e.type === "conquest" && (e.winner === mySlot || e.loser === mySlot))
            return sfx(e.winner === mySlot ? "win" : "lose");
        if (e.type === "built" && e.slot === mySlot) return sfx("built");
    };

    useEffect(() => {
        const now = performance.now();
        const relations = w.nations.find((n) => n.slot === mySlot)?.relations;
        const fresh = [];
        const cityDeaths = [];
        let warned = false;
        // Per-type sound budget for this drain (see CAPPED_SFX above).
        const sfxCount = {};
        for (const e of w.events) {
            if (seen.current.has(e.id)) continue;
            seen.current.add(e.id);
            if (!CAPPED_SFX.has(e.type) || (sfxCount[e.type] = (sfxCount[e.type] || 0) + 1) <= SFX_PER_TYPE)
                eventSound(e);
            if (e.type === "destroy" && e.kind === "city") {
                const c = byId(w.cities, e.cityId);
                if (c) cityDeaths.push({name: c.name, mine: c.slot === mySlot, fallout: !!e.fallout});
            }
            // Attack warning: a seen launch at the player, or a track radar picked up mid-flight.
            if (
                (e.type === "launch" && e.tgtSlot === mySlot && e.seen?.includes(mySlot)) ||
                (e.type === "detected" && e.slot === mySlot)
            ) {
                warned = true;
            }
            // A new fallout cloud over one of the player's cities warns once, even from the player's own strike.
            if (
                e.type === "fallout" &&
                w.cities.some(
                    (c) => c.alive && c.slot === mySlot && haversine(e.lng, e.lat, c.lng, c.lat) <= FALLOUT.radiusKm,
                )
            ) {
                setErr({msg: "Radioactive fallout over your territory.", kind: "warn"});
                setTimeout(() => setErr(null), 3000);
            }
            // Each explosion carries its own expiry stamp; the batched prune
            // below (not a per-explosion timer) removes it once it's played out.
            if (e.type === "intercept")
                fresh.push({
                    id: e.id,
                    lng: e.lng,
                    lat: e.lat,
                    kind: "intercept",
                    ...impacts.current.cause(w, e, mapRef.current),
                    alt: e.alt || 0,
                    until: now + lifeOf("intercept"),
                });
            else if (e.type === "miss")
                fresh.push({
                    id: e.id,
                    lng: e.lng,
                    lat: e.lat,
                    kind: "miss",
                    alt: e.alt || 0,
                    until: now + lifeOf("miss"),
                });
            else if (e.type === "mirv" && (!e.seen || e.seen.includes(mySlot)))
                fresh.push({
                    id: e.id,
                    lng: e.lng,
                    lat: e.lat,
                    kind: "mirv",
                    alt: e.alt || 0,
                    until: now + lifeOf("mirv"),
                });
            else if (e.type === "hit" || e.type === "destroy") {
                const cause = impacts.current.cause(w, e, mapRef.current);
                fresh.push({
                    id: e.id,
                    lng: e.lng,
                    lat: e.lat,
                    kind: e.type,
                    ...cause,
                    side: sideOfSlot(e.slot, mySlot, relations),
                    alt: 0,
                    until: now + lifeOf(e.type, cause.warhead),
                });
                // A kill mark over the fireball sets a kill apart from a hit. Cities have their own toast.
                if (e.type === "destroy" && e.kind === "unit")
                    fresh.push({
                        id: `${e.id}-kill`,
                        lng: e.lng,
                        lat: e.lat,
                        kind: "kill",
                        alt: 0,
                        until: now + lifeOf("kill"),
                    });
            }
        }
        if (warned) {
            setErr({msg: launchNotice(w, mySlot), kind: "err"});
            setTimeout(() => setErr(null), 3200);
        }
        // One city-death toast per tick, so a MIRV raises one notice. The player's own losses win the slot.
        if (cityDeaths.length) {
            const fmtList = (names) => names.slice(0, 2).join(", ") + (names.length > 2 ? ` +${names.length - 2}` : "");
            const mine = cityDeaths.filter((d) => d.mine);
            const mineLost = mine.map((d) => d.name);
            const enemyLost = cityDeaths.filter((d) => !d.mine).map((d) => d.name);
            if (mineLost.length)
                setErr({
                    msg: `Lost ${fmtList(mineLost)}${mine.every((d) => d.fallout) ? " to fallout" : ""}`,
                    kind: "err",
                });
            else if (enemyLost.length) setErr({msg: `${fmtList(enemyLost)} destroyed`, kind: "info"});
            setTimeout(() => setErr(null), 3200);
        }
        if (seen.current.size > 500) seen.current = new Set(w.events.map((e) => e.id));
        if (w.over && !seen.current.has("over")) {
            seen.current.add("over");
            sfx(w.winnerSlot === mySlot ? "win" : "lose");
            onGameEnd?.({result: w.winnerSlot === mySlot ? "win" : "loss"});
        }
        // Prune finished explosions here, once per tick: a timer per explosion would turn a barrage into
        // hundreds of full renders.
        impacts.current.remember(w);
        const shown = fresh.filter((x) => blastInView(mapRef.current, x));
        setExplosions((list) => {
            const live = pruneExplosions(list, now);
            return shown.length ? [...live, ...shown] : live;
        });
        // The drain stalls with the tick (pause, game over), so one coarse
        // fallback per batch sweeps the stragglers once their animations end.
        if (shown.length)
            setTimeout(() => setExplosions((list) => pruneExplosions(list, performance.now())), LONGEST_MS + 100);
    }, [w.time]);
}
