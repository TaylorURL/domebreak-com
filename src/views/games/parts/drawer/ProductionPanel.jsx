// The Build drawer. Picking a unit starts placing it on the map; picking a warhead adds it
// to the queue. All changes go through the api.
import {useState} from "react";
import {DrawerScreen, DrawerTabs} from "./PanelFrame.jsx";
import UnitIcon from "../../../../components/icons/UnitIcon.jsx";
import Icon from "../../../../components/icons/Icon.jsx";
import Points from "../../../../components/stats/Points.jsx";
import Meter from "../../../../components/stats/Meter.jsx";
import {
    armamentOf,
    gdpOf,
    HANGAR_SPEC,
    incomeOf,
    industryCapOf,
    industryCountOf,
    industryPendingOf,
    launchersForAmmo,
    UNIT_ICON,
    unitLabel,
    unitLockReason,
    UNITS,
    upkeepOf,
    WARHEAD_ORDER,
    WARHEADS,
} from "../../../../models/worlds/World.js";
import {FALLOUT, INTERCEPT_CAP, WARHEAD_ICON} from "../../../../constants/games/GameConstants.js";
import {fmtGdp, fmtKm, fmtNet} from "../../../../utils/formatting/FormatUtility.js";
import {
    prodEta,
    prodGroups,
    prodIcon,
    prodLabel,
    prodSite,
    prodTime,
    PROD_CATEGORIES,
} from "../../../../utils/production/ProductionLabelUtility.js";
import {hotbarKeyOf} from "../../../../constants/hotbar/HotbarConstants.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {miniButton} from "../../../../constants/styles/VariantConstants.js";

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const GROUPS = prodGroups();
// Each tab wears the picture of the first thing under it.
const TABS = [
    ...PROD_CATEGORIES.map((id) => ({id, label: id, icon: UNIT_ICON[GROUPS[id][0][0]]})),
    {id: "Munitions", label: "Munitions", icon: WARHEAD_ICON.standard},
];

// The opening of a description, which says what the thing is.
const gist = (desc) => (desc || "").split(/[.,:;] /)[0].replace(/\.$/, "");

// One readout in the strip under the tabs: a mono figure over its name.
function Readout({label, value, tone}) {
    return (
        <div className="flex flex-col gap-[3px] min-w-0 px-3 py-[6px] border-r border-line last:border-r-0">
            <b className={cn("font-mono tabular-nums text-[13px] font-semibold leading-none truncate", tone)}>
                {value}
            </b>
            <span className="text-[12px] leading-none text-faint truncate">{label}</span>
        </div>
    );
}

export default function ProductionPanel({world, api, mySlot, placing, setPlacing, onClose}) {
    const me = world.nations.find((n) => n.slot === mySlot);
    const points = me?.points ?? 0;
    const income = incomeOf(world, mySlot),
        upkeep = upkeepOf(world, mySlot),
        net = income - upkeep;
    const industryCount = industryCountOf(world, mySlot),
        industryCap = industryCapOf(world, mySlot);
    const industryUsed = industryCount + industryPendingOf(world, mySlot);
    const ammo = me?.ammo || {};
    const cur = me?.prod?.current || null;
    const queue = me?.prod?.queue || [];
    const mine = world.units.filter((u) => u.slot === mySlot);
    const queuedOf = (kind, type) =>
        (cur?.item.kind === kind && cur?.item.type === type ? 1 : 0) +
        queue.filter((it) => it.kind === kind && it.type === type).length;

    const [tab, setTab] = useState(PROD_CATEGORIES[0]);

    // Picking a unit arms placement and drops back to the map; clicking the
    // armed unit again disarms it without closing the drawer.
    const pick = (key) => setPlacing(placing === key ? null : key);

    const label = (it) => prodLabel(it, me?.iso);

    // The full stat sheet, for the tooltip. The row itself shows what the unit is and the two figures a
    // decision is made on.
    const statsFor = (u) => {
        const rows = [];
        if (u.kind === "defense") {
            rows.push(`Intercept ${Math.round(Math.min(INTERCEPT_CAP, u.intercept) * 100)}%`);
            rows.push(`Engage range ${fmtKm(u.range)}`);
            if (u.minRange) rows.push(`Min range ${fmtKm(u.minRange)}`);
            rows.push(`Reload ${u.reload.toFixed(1)}s`);
            rows.push(`Shot cost ${u.fireCost}`);
        } else if (u.kind === "offense") {
            rows.push(`Damage ${Math.round(u.damage)}`);
            rows.push(`Strike range ${fmtKm(u.range)}`);
            rows.push(`Reload ${u.reload.toFixed(1)}s`);
            if (u.speed) rows.push(`Missile speed ${u.speed} km/s`);
        } else if (u.detect) {
            rows.push(`Detection ${fmtKm(u.radarKm || u.range)}`);
            rows.push(u.warnOnly ? "Warning only" : "Fire control");
        } else if (u.kind === "industry") {
            rows.push(`Output +${u.output}/s`);
            rows.push(`GDP +$${u.gdpAdd}T`);
        }
        if (u.navalSpeed) rows.push(`Speed ${u.navalSpeed} kn`);
        if (u.airSpeed) rows.push(`Air speed ${u.airSpeed} kn`);
        return rows;
    };

    const unitTile = (key, u) => {
        // Null when buildable, else why not. A locked tile is dimmed, shows the reason in
        // place of the cost, and can't be placed.
        const lock = unitLockReason(world, mySlot, key);
        const afford = points >= u.cost && (net >= 0 || u.kind === "industry");
        const qn = queuedOf("unit", key);
        const spec = HANGAR_SPEC[key];
        const wing = spec ? Object.values(spec).reduce((a, b) => a + b, 0) : 0;
        const arm = armamentOf(key, me?.iso);
        // The key the command deck binds this type to, so the tile states the
        // shortcut that places it without leaving the map.
        const slotKey = hotbarKeyOf(key);
        const line = u.wing
            ? `Air wing of ${wing} aircraft`
            : arm
              ? `Fires ${arm}`
              : u.kind === "industry"
                ? `+${u.output}/s income, +$${u.gdpAdd}T GDP`
                : `${cap(u.kind)}${u.range ? `, ${fmtKm(u.range)}` : ""}`;
        return (
            <button
                key={key}
                className={cn("db-tile", placing === key && "sel", lock && "locked", !lock && !afford && "opacity-60")}
                onClick={() => !lock && pick(key)}
                disabled={!!lock}
                aria-label={lock ? `${unitLabel(key, me?.iso)}, locked: ${lock}` : `${unitLabel(key, me?.iso)}`}
                title={[lock || line, u.desc, ...statsFor(u), `Build time ${u.buildTime}s`, `Upkeep ${u.upkeep}/s`]
                    .filter(Boolean)
                    .join(" · ")}
            >
                <UnitIcon
                    name={UNIT_ICON[key]}
                    size={36}
                    className={cn("flex-none", placing === key ? "text-text" : "text-dim")}
                />
                <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-2">
                        <b className="min-w-0 truncate font-semibold text-[13px] leading-[17px]">
                            {unitLabel(key, me?.iso)}
                        </b>
                        {slotKey && !lock && <span className="db-kbd flex-none">{slotKey}</span>}
                    </span>
                    <span className="db-gist">{lock || gist(u.desc)}</span>
                </span>
                {!lock && (
                    <span className="flex-none flex flex-col items-end gap-[5px] font-mono text-[12px] font-medium leading-none text-dim">
                        <Points value={u.cost} size={10} className="text-text" />
                        <span className="whitespace-nowrap">{qn > 0 ? `${qn} queued` : `${u.buildTime}s`}</span>
                    </span>
                )}
            </button>
        );
    };

    const ammoTile = (key) => {
        const wh = WARHEADS[key];
        const stock = ammo[key] || 0;
        const afford = points >= wh.prodCost;
        const qn = queuedOf("ammo", key);
        const fallout = FALLOUT.warheads.includes(key);
        const users = launchersForAmmo(key); // launcher types cleared to fire this warhead
        return (
            <button
                key={key}
                className={cn("db-tile", !afford && "opacity-60")}
                onClick={(e) => {
                    for (let i = 0, n = e.shiftKey ? 5 : 1; i < n; i++) if (api.produceAmmo(key)?.error) break;
                }}
                aria-label={`${wh.name}, ${wh.prodCost} points, ${stock} in stock. Shift-click to queue five.`}
                title={[
                    wh.desc,
                    users.length ? `Fires from ${users.map((t) => unitLabel(t, me?.iso)).join(", ")}` : null,
                    fallout ? "Contaminates ground zero with radioactive fallout" : null,
                    `Build time ${wh.prodTime}s`,
                    "Shift-click to queue five",
                ]
                    .filter(Boolean)
                    .join(" · ")}
            >
                <UnitIcon name={WARHEAD_ICON[key]} size={36} className="flex-none text-dim" />
                <span className="flex-1 min-w-0">
                    <b className="block truncate font-semibold text-[13px] leading-[17px]">{wh.name}</b>
                    <span className="db-gist">{gist(wh.desc)}</span>
                </span>
                <span className="flex-none flex flex-col items-end gap-[5px] font-mono text-[12px] font-medium leading-none text-dim">
                    <Points value={wh.prodCost} size={10} className="text-text" />
                    <span className="whitespace-nowrap">{qn > 0 ? `${qn} queued` : `${stock} held`}</span>
                </span>
            </button>
        );
    };

    const queueCount = (cur ? 1 : 0) + queue.length;
    const site = cur ? prodSite(cur.item, world, mySlot) : null;

    return (
        <DrawerScreen
            title="Build"
            labelledBy="db-drawer-build"
            caption={
                <>
                    <Points value={Math.floor(points)} size={10} className="text-text" /> · Industry{" "}
                    <b>
                        {industryUsed} / {industryCap}
                    </b>
                </>
            }
            onClose={onClose}
            tabs={<DrawerTabs items={TABS} value={tab} onChange={setTab} label="Arsenal categories" />}
            foot={
                <div className="db-scroll max-h-[136px] [@media(max-height:800px)]:max-h-[104px] overflow-y-auto px-3 py-[7px]">
                    <h4 className="db-sec m-0 mb-[2px] leading-[20px] [@media(max-height:800px)]:hidden">
                        Queue{queueCount > 0 ? ` · ${queueCount}` : ""}
                    </h4>
                    {queueCount === 0 && (
                        <p className="m-0 text-[12px] leading-[1.4] text-faint">
                            The line sits idle. Pick a system to put it to work.
                        </p>
                    )}
                    {cur && (
                        <button
                            className="flex items-center gap-[10px] w-full h-[22px] text-left"
                            onClick={() => api.cancelProd(-1)}
                            title="Building. Click to cancel for a refund"
                        >
                            <UnitIcon name={prodIcon(cur.item)} size={16} className="text-text" />
                            <b className="font-semibold text-[13px] whitespace-nowrap overflow-hidden text-ellipsis max-w-[120px]">
                                {label(cur.item)}
                            </b>
                            <Meter
                                frac={cur.progress}
                                className="flex-1 min-w-[40px]"
                                ariaLabel={`${label(cur.item)} progress`}
                            />
                            <span className="font-mono text-[12px] font-medium text-dim whitespace-nowrap">
                                {prodEta(cur)}s{site ? ` · ${site}` : ""}
                            </span>
                        </button>
                    )}
                    {queue.map((it, i) => (
                        <button
                            key={i}
                            className="group flex items-center gap-[10px] w-full h-[22px] text-left"
                            onClick={() => api.cancelProd(i)}
                            title={`${label(it)}, ${prodTime(it)}s. Click to cancel`}
                        >
                            <span className="w-4 font-mono text-[12px] text-faint">{i + 2}</span>
                            <UnitIcon name={prodIcon(it)} size={16} className="text-dim" />
                            <span className="flex-1 min-w-0 text-[12px] text-dim whitespace-nowrap overflow-hidden text-ellipsis">
                                {label(it)}
                            </span>
                            <span className="font-mono text-[12px] text-faint whitespace-nowrap">{prodTime(it)}s</span>
                            <Icon name="close" size={11} className="text-faint group-hover:text-danger" />
                        </button>
                    ))}
                </div>
            }
        >
            <div className="grid grid-cols-4 border-b border-line">
                <Readout label="Income" value={`+${income.toFixed(1)}`} />
                <Readout label="Upkeep" value={upkeep > 0 ? `−${upkeep.toFixed(1)}` : upkeep.toFixed(1)} />
                <Readout label="GDP" value={fmtGdp(gdpOf(world, mySlot), 1)} />
                <Readout label="Fielded" value={mine.length} />
            </div>
            {net < 0 && (
                <p className="m-0 mx-3 mt-3 px-3 py-2 text-[12px] leading-[1.4] text-text border-l-[3px] border-danger bg-[rgba(224,87,79,0.08)]">
                    In deficit at {fmtNet(net, 1)}/s. Build industry or scrap units to recover.
                </p>
            )}
            {placing && (
                <div className="mx-3 mt-3 px-3 py-2 text-[12px] leading-[1.4] text-text border-l-[3px] border-accent bg-accent-soft">
                    Placing <b className="font-semibold">{unitLabel(placing, me?.iso)}</b>. Click{" "}
                    {UNITS[placing].coastal
                        ? "your coastline"
                        : UNITS[placing].domain === "sea"
                          ? "your coastal waters"
                          : "your territory"}{" "}
                    to site it, and hold Shift to place several.
                    <button className={cn(miniButton(), "ml-2 align-middle")} onClick={() => setPlacing(null)}>
                        Cancel
                    </button>
                </div>
            )}
            <div className="flex flex-col">
                {tab === "Munitions"
                    ? WARHEAD_ORDER.map(ammoTile)
                    : (GROUPS[tab] || []).map(([k, u]) => unitTile(k, u))}
            </div>
        </DrawerScreen>
    );
}
