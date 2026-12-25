// The card for the selected unit or city. Full stats sit behind Details, so the card
// stays short and the map under it stays readable.
import {useMemo, useState} from "react";
import UnitIcon from "../../../../components/icons/UnitIcon.jsx";
import Icon from "../../../../components/icons/Icon.jsx";
import Meter from "../../../../components/stats/Meter.jsx";
import StatRows from "./StatRows.jsx";
import PayloadPicker from "./PayloadPicker.jsx";
import Hangar from "./Hangar.jsx";
import Leadership from "./Leadership.jsx";
import GroundCapture from "./GroundCapture.jsx";
import {
    allowedAmmo,
    formationGuideOf,
    haversine,
    initialWarhead,
    radarRangeOf,
    defenseRange,
    UNIT_ICON,
    UNITS,
} from "../../../../models/worlds/World.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {clamp01} from "../../../../utils/math/MathUtility.js";
import {fmtKm} from "../../../../utils/formatting/FormatUtility.js";

// Past this distance the nearest city says nothing useful, so only the owner is shown.
const PLACE_KM = 600;

// Range, then ammo (or health if the unit has no ammo), then status.
function statBoxes(w, u, def, nation) {
    const range = def.detect
        ? radarRangeOf(u.type)
        : def.kind === "defense"
          ? defenseRange(w, u)
          : def.sortieKm || def.range || def.radarKm || 0;
    const loaded = def.warheads ? u.warhead || initialWarhead(u.type) : null;
    const ammo = loaded
        ? {label: "Ammo", value: String(nation?.ammo?.[loaded] ?? 0)}
        : {label: "Integrity", value: `${Math.round(u.hp)}/${def.hp}`};
    return [{label: "Range", value: range ? fmtKm(range) : "—"}, ammo, status(u, def)];
}

// Status is the one place a stat box carries colour: green when the unit is
// ready to do its job, plain white while it is doing it, dim while it cannot.
function status(u, def) {
    if (u.cooldown > 0) return {label: "Status", value: "Reloading", tone: "dim"};
    if (u.targetId) return {label: "Status", value: "Engaged"};
    if (u.followId) return {label: "Status", value: "In Formation"};
    if (u.dest)
        return {
            label: "Status",
            value: def.navalSpeed ? "Under Way" : def.landSpeed ? "On the March" : "Relocating",
        };
    return {label: "Status", value: "Ready", tone: "ok"};
}

// Nearest settlement to the unit, as "City, State". A unit far out at sea or in
// orbit has no place name, so the sub line falls back to the owner alone.
function placeOf(w, u) {
    let best = Infinity,
        found = null;
    for (const c of w.cities) {
        const d = haversine(u.lng, u.lat, c.lng, c.lat);
        if (d < best) {
            best = d;
            found = c;
        }
    }
    if (!found || best > PLACE_KM) return null;
    return found.state ? `${found.name}, ${found.state}` : found.name;
}

// Whether the Details disclosure is open, carried across every selection for the
// rest of the session so a player who wants the full sheet opens it once.
let detailsOpen = false;

export default function SelectionPanel({
    selectedUnit,
    w,
    myNation,
    mySlot,
    api,
    labelOf,
    teamColor,
    unitStats,
    moving,
    setMoving,
    following,
    setFollowing,
    setPlacing,
    attackMode,
    setAttackMode,
    flash,
}) {
    const def = UNITS[selectedUnit.type];
    const mine = selectedUnit.slot === mySlot;
    const hpFrac = clamp01(selectedUnit.hp / def.hp);
    const owner = w.nations.find((n) => n.slot === selectedUnit.slot);
    // Rounded to 1/20 of a degree, so a moving ship doesn't search the cities every tick.
    const cell = `${selectedUnit.id}:${Math.round(selectedUnit.lng * 20)}:${Math.round(selectedUnit.lat * 20)}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const place = useMemo(() => placeOf(w, selectedUnit), [cell]);
    const sub = [place, mine ? "yours" : owner?.name].filter(Boolean).join(" · ");
    const boxes = statBoxes(w, selectedUnit, def, myNation);
    const blurb = def.desc || def.hint;
    const detailRows = unitStats(selectedUnit) || [];
    const [details, setDetails] = useState(detailsOpen);
    const toggleDetails = () => {
        detailsOpen = !details;
        setDetails(detailsOpen);
    };

    // Every order this unit answers to, in one list, laid out three to a row.
    const orders = [];
    if (mine && def.kind === "offense")
        orders.push(
            selectedUnit.targetId
                ? {label: "Hold Fire", on: true, onClick: () => api.commandAttack(selectedUnit.id, null)}
                : {
                      label: attackMode ? "Pick a Target…" : "Command Attack",
                      on: attackMode,
                      onClick: () => setAttackMode((v) => !v),
                  },
        );
    if (mine && def.sortieKm)
        orders.push(
            selectedUnit.targetId
                ? {label: "Stand Down", on: true, onClick: () => api.commandAttack(selectedUnit.id, null)}
                : {
                      label: attackMode ? "Pick a Target…" : "Command Sortie",
                      on: attackMode,
                      onClick: () => setAttackMode((v) => !v),
                  },
        );
    if (mine) {
        const moveLabel = def.navalSpeed ? "Set Sail" : def.landSpeed ? "March" : "Move";
        orders.push({
            label: moving === selectedUnit.id ? "Pick a Spot…" : moveLabel,
            on: moving === selectedUnit.id,
            onClick: () => {
                setMoving(moving === selectedUnit.id ? null : selectedUnit.id);
                setFollowing(null);
                setPlacing(null);
            },
        });
        if ((def.navalSpeed || def.landSpeed) && selectedUnit.dest)
            orders.push({
                label: def.navalSpeed ? "All Stop" : "Halt",
                onClick: () => api.stopSail(selectedUnit.id),
            });
        if (def.navalSpeed)
            orders.push(
                selectedUnit.followId
                    ? {label: "Break Formation", on: true, onClick: () => api.stopFollow(selectedUnit.id)}
                    : {
                          label: following === selectedUnit.id ? "Pick a Ship…" : "Follow Ship",
                          on: following === selectedUnit.id,
                          onClick: () => {
                              setFollowing(following === selectedUnit.id ? null : selectedUnit.id);
                              setMoving(null);
                              setPlacing(null);
                          },
                      },
            );
    }
    const orderRows = [];
    for (let i = 0; i < orders.length; i += 3) orderRows.push(orders.slice(i, i + 3));

    const guide = selectedUnit.followId ? formationGuideOf(w, selectedUnit) : null;

    return (
        <div
            role="region"
            aria-label="Selected unit"
            className="absolute left-[480px] bottom-[128px] z-5 w-[360px] pointer-events-auto motion-safe:animate-[dbPop_180ms_var(--ease-out)]"
        >
            <div className="db-hud-panel db-scroll max-h-[min(640px,calc(100vh-260px))] overflow-y-auto px-[14px] pt-3 pb-[14px]">
                <div className="flex items-center gap-[10px]">
                    <UnitIcon name={UNIT_ICON[selectedUnit.type]} color={teamColor(selectedUnit.slot)} size={26} />
                    <div className="min-w-0">
                        <b className="block text-[15px] font-semibold leading-[1.25] truncate">
                            {labelOf(selectedUnit.type, selectedUnit.slot)}
                        </b>
                        <small className="block text-[11.5px] text-faint leading-[1.3] truncate">{sub}</small>
                    </div>
                </div>

                <div className="grid grid-cols-3 gap-2 my-3">
                    {boxes.map((b) => (
                        <div key={b.label} className={cn("db-statbox", b.tone)}>
                            <b>{b.value}</b>
                            <span>{b.label}</span>
                        </div>
                    ))}
                </div>

                {orderRows.map((row, i) => (
                    <div key={i} className="flex gap-1.5 mb-1.5">
                        {row.map((o) => (
                            <button
                                key={o.label}
                                className={cn("db-ibtn flex-1 min-w-0 px-2", o.on && "on")}
                                aria-pressed={!!o.on}
                                onClick={o.onClick}
                            >
                                <span className="truncate">{o.label}</span>
                            </button>
                        ))}
                    </div>
                ))}

                {selectedUnit.followId && (
                    <p className="mt-1 mb-0 text-[11px] leading-[1.45] text-faint">
                        {guide ? (
                            <>
                                Keeping station on <span className="text-text">{labelOf(guide.type, guide.slot)}</span>.
                            </>
                        ) : (
                            "Formation guide lost. Holding position."
                        )}
                    </p>
                )}

                {!!def.warheads && (
                    <div className="mt-3">
                        <div className="flex items-baseline justify-between">
                            <span className="text-[11px] font-medium text-faint">Integrity</span>
                            <b className="font-mono tabular-nums text-[11.5px] font-semibold">
                                {Math.round(selectedUnit.hp)}/{def.hp}
                            </b>
                        </div>
                        <Meter
                            frac={hpFrac}
                            fillClass={hpFrac <= 0.35 ? "bg-danger" : "bg-accent"}
                            ariaLabel="Integrity"
                            className="mt-1.5 h-[4px]"
                        />
                    </div>
                )}

                {(blurb || detailRows.length > 0) && (
                    <div className="mt-2">
                        <button
                            type="button"
                            className="db-ibtn sm ghost w-full px-0"
                            aria-expanded={details}
                            onClick={toggleDetails}
                        >
                            <span>Details</span>
                            <Icon name={details ? "chevron-up" : "chevron-down"} size={14} />
                        </button>
                        {details && (
                            <>
                                {blurb && <p className="text-[11.5px] leading-[1.5] text-dim mt-2 mb-0">{blurb}</p>}
                                {detailRows.length > 0 && <StatRows rows={detailRows} className="mt-2" />}
                            </>
                        )}
                    </div>
                )}

                {mine && def.warheads && allowedAmmo(selectedUnit.type).length > 1 && (
                    <PayloadPicker unit={selectedUnit} def={def} myNation={myNation} api={api} />
                )}

                {mine && (!!def.airSpeed || !!def.sortieKm) && <StanceButtons unit={selectedUnit} api={api} />}

                {mine && !!def.wing && (
                    <Hangar
                        unit={selectedUnit}
                        w={w}
                        myNation={myNation}
                        mySlot={mySlot}
                        api={api}
                        labelOf={labelOf}
                        teamColor={teamColor}
                        flash={flash}
                    />
                )}

                {mine && selectedUnit.type === "bunker" && <Leadership w={w} mySlot={mySlot} api={api} flash={flash} />}

                {mine && !!def.capture && (
                    <GroundCapture unit={selectedUnit} w={w} mySlot={mySlot} api={api} teamColor={teamColor} />
                )}
            </div>
        </div>
    );
}

// Hostile fires at any enemy in range; Defensive (the default) fires only when attacked.
function StanceButtons({unit, api}) {
    const stance = unit.stance || "defensive";
    const opts = [
        ["defensive", "Defensive", "Hold fire unless attacked, then return fire on the attacker."],
        ["hostile", "Hostile", "Engage any enemy unit, aircraft, or city that comes within range."],
    ];
    return (
        <div className="mt-3">
            <span className="db-kicker">Engagement Stance</span>
            <div className="flex gap-1.5">
                {opts.map(([k, lbl, tip]) => (
                    <button
                        key={k}
                        className={cn("db-ibtn flex-1 min-w-0", stance === k && "on")}
                        aria-pressed={stance === k}
                        title={tip}
                        onClick={() => api.setStance(unit.id, k)}
                    >
                        {lbl}
                    </button>
                ))}
            </div>
        </div>
    );
}
