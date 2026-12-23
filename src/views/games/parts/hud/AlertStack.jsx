import {useEffect, useRef, useState} from "react";
import {atWar, leadershipStatus, unitLabel} from "../../../../models/worlds/World.js";
import {DIPLOMACY} from "../../../../constants/games/GameConstants.js";
import Flag from "../../../../components/icons/Flag.jsx";
import Icon from "../../../../components/icons/Icon.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {button} from "../../../../constants/styles/VariantConstants.js";
import {inboundMissiles} from "../../../../utils/alerts/InboundMissileUtility.js";
import {useMediaQuery} from "../../../../hooks/lifecycle/useMediaQuery.js";
import {plural} from "../../../../utils/formatting/FormatUtility.js";

// How long the end-of-grace card stays up before it retires itself.
const GRACE_END_MS = 6000;
// How many cards show before the rest fold behind a count. A window under this size keeps the map to itself, so it
// gets one.
const OPEN_CARDS = 2;
const ROOMY = "(min-width: 1800px) and (min-height: 1000px)";

// hh:mm:ss countdown, fixed width so the seconds tick without the label moving.
function formatHms(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

// Seconds to impact as m:ss.
const formatEta = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

// "Brazil, Mexico and Spain" — the enemy roll, capped so a twelve-power war
// still reads in one line.
function nameList(names) {
    if (names.length <= 3) {
        if (names.length <= 1) return names[0] || "";
        return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
    }
    return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more powers`;
}

// The button is blue only when it's the suggested move on a non-danger alert and can be
// done now. Otherwise it's an outline button.
function Alert({tone, icon, title, body, action, onDismiss, dismissLabel, live, more, through}) {
    return (
        <div
            className={cn(
                "relative flex flex-wrap items-center gap-x-3 gap-y-2 pl-4 py-[10px] db-cut border motion-safe:animate-[dbPop_200ms_var(--ease-out)]",
                live ? "border-red" : "border-line",
                onDismiss ? "pr-9" : "pr-3",
                through ? "pointer-events-none [&_button]:pointer-events-auto" : "pointer-events-auto",
                through ? "bg-[#0c0f14b8]" : live ? "bg-[#2a1316]" : "bg-panel",
            )}
            role={tone === "danger" ? "alert" : "status"}
            aria-live={live ? "off" : tone === "danger" ? "assertive" : "polite"}
        >
            <i
                className={cn(
                    "absolute -left-px -top-px -bottom-px w-[5px] rounded-l",
                    tone === "danger" ? "bg-red" : "bg-accent",
                )}
                aria-hidden="true"
            />
            <Icon name={icon} size={24} className={cn("flex-none", tone === "danger" ? "text-red" : "text-text")} />
            <div className="flex-[1_1_110px] min-w-0">
                <b className="block truncate font-display text-[16px] font-semibold leading-tight">{title}</b>
                <span className={cn("block mt-px text-[13px] leading-snug text-dim", live && "truncate")}>{body}</span>
            </div>
            {(action || more) && (
                <div className="flex-none flex items-center gap-2">
                    {action}
                    {more}
                </div>
            )}
            {onDismiss && (
                <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 grid place-items-center w-6 h-6 text-faint transition-colors duration-[var(--dur-fast)] hover:text-text"
                    onClick={onDismiss}
                    title={dismissLabel}
                    aria-label={dismissLabel}
                >
                    <Icon name="close" size={13} />
                </button>
            )}
        </div>
    );
}

const ACTION = "flex-none h-7 px-[10px] text-[12px] whitespace-nowrap";

// "Dallas, Denver, Omaha and 2 more cities"
const placeList = (names) =>
    names.length > 3
        ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more ${plural(names.length - 3, "city", "cities")}`
        : names.join(", ") || "the field";

const targetName = (t) => t.name || unitLabel(t.type);

// A card leaves when its problem ends or the player dismisses it.
// `picking` means the next click on the map is an order, so the cards let it through everywhere but on their buttons.
export default function AlertStack({
    world,
    api,
    mySlot,
    onOpenPanel,
    onOpenCountry,
    onShow,
    flash,
    max = OPEN_CARDS,
    picking = false,
}) {
    const [dismissed, setDismissed] = useState({});
    const drop = (key) => setDismissed((d) => ({...d, [key]: true}));
    const roomy = useMediaQuery(ROOMY);
    const [unfolded, setUnfolded] = useState(false);

    const lead = leadershipStatus(world, mySlot);
    const me = world.nations.find((n) => n.slot === mySlot);
    const enemies = world.nations.filter((n) => n.slot !== mySlot && n.alive && atWar(world, mySlot, n.slot));
    const grace = world?.rules?.playerGraceSec ?? DIPLOMACY.playerGraceSec;
    const graceLeft = Math.max(0, grace - (world?.time ?? 0));
    const graceOn = grace > 0 && graceLeft > 0;

    // The end-of-grace notice fires once per match, the moment the window closes.
    const [graceEnded, setGraceEnded] = useState(false);
    const wasGrace = useRef(graceOn);
    const firedGrace = useRef(false);
    useEffect(() => {
        if (graceOn) {
            wasGrace.current = true;
            return;
        }
        if (!wasGrace.current || firedGrace.current || grace <= 0) return;
        firedGrace.current = true;
        setGraceEnded(true);
        const t = setTimeout(() => setGraceEnded(false), GRACE_END_MS);
        return () => clearTimeout(t);
    }, [graceOn, grace]);

    // A new war brings back every card the player had put away.
    const atWarWith = enemies.map((n) => n.slot).join(",");
    const lastWar = useRef(atWarWith);
    useEffect(() => {
        const before = lastWar.current.split(",");
        lastWar.current = atWarWith;
        if (atWarWith && atWarWith.split(",").some((slot) => !before.includes(slot))) setDismissed({});
    }, [atWarWith]);

    // Fire a leadership order and surface whatever the engine rejects it with.
    const act = (fn) => {
        const r = fn();
        if (r?.error) flash?.(r.error, "err");
    };

    // Every card as [key, props], most pressing first.
    const cards = [];

    const sheltering = lead?.mode === "shelter";
    const exposed = !!lead?.atWar && lead.exposed && !sheltering;
    const infra = !lead?.hasBunker
        ? "Build a Leadership Bunker to shelter your leaders."
        : !lead.hasAirstrip
          ? "Build an Airstrip to fly the airlift."
          : null;
    const shelterButton = (
        <button
            key="shelter"
            type="button"
            className={cn(button({variant: infra ? "default" : "primary"}), ACTION)}
            disabled={!!infra}
            onClick={() => act(api.shelterLeadership)}
            title={infra || "Airlift exposed leaders into the bunker."}
        >
            Shelter
        </button>
    );

    // Missiles on their way in, with what they will hit and when. Dismissing the card covers the missiles seen so
    // far, so a new one brings it back, and one on its way to a city with leaders in it can't be dismissed.
    const inbound = inboundMissiles(world, mySlot);
    const underFire = inbound.length > 0;
    const atLeaders = inbound.some((m) => m.target.leaders > 0);
    const showInbound = atLeaders || inbound.some((m) => !dismissed[m.id]);
    // With room for one card, the inbound card carries the Shelter button.
    const joined = showInbound && exposed && (!roomy || max < 2);
    if (showInbound) {
        const first = inbound[0].target;
        const named = [...new Map(inbound.map((m) => [m.target.id, m])).values()].slice(0, 3);
        cards.push([
            "inbound",
            {
                tone: "danger",
                live: true,
                icon: "alert",
                title: `${inbound.length} ${plural(inbound.length, "missile")} inbound`,
                body: named.map((m, i) => (
                    <span key={m.target.id} className="whitespace-nowrap">
                        {i > 0 && " · "}
                        {targetName(m.target)}{" "}
                        <span className="font-mono font-semibold text-text">{formatEta(m.eta)}</span>
                    </span>
                )),
                action: (
                    <>
                        <button type="button" className={cn(button(), ACTION)} onClick={() => onShow?.(first)}>
                            Show Target
                        </button>
                        {joined && shelterButton}
                    </>
                ),
                dismissLabel: "Dismiss the inbound alert",
                onDismiss: atLeaders
                    ? null
                    : () => setDismissed((d) => ({...d, ...Object.fromEntries(inbound.map((m) => [m.id, true]))})),
            },
        ]);
    }

    // Leaders in the open during a war. It stays up while missiles are on the way, and put away it still leaves its
    // button.
    const putAway = exposed && !joined && !underFire && !!dismissed["lead:exposed"];
    if (exposed && !joined && !putAway)
        cards.push([
            "lead:exposed",
            {
                tone: "warn",
                icon: "crown",
                title: "Leadership is exposed",
                body: infra || `Your leaders sit in ${placeList(lead.sites)}. A strike there decapitates you.`,
                action: shelterButton,
                dismissLabel: "Dismiss the leadership alert",
                onDismiss: underFire ? null : () => drop("lead:exposed"),
            },
        ]);

    // War. Keyed on the enemy roll, so a fresh declaration raises the card again
    // after the last one was dismissed.
    const warKey = `war:${enemies
        .map((n) => n.slot)
        .sort((a, b) => a - b)
        .join(",")}`;
    if (enemies.length && !dismissed[warKey]) {
        cards.push([
            warKey,
            {
                tone: "danger",
                icon: "alert",
                title: "War declared",
                body: (
                    <>
                        {nameList(enemies.map((n) => n.name))}{" "}
                        {enemies.length === 1 ? "is at war with you." : "are at war with you."}
                        <span className="inline-flex align-middle gap-1 ml-[6px]">
                            {enemies.slice(0, 6).map((n) => (
                                <button
                                    type="button"
                                    key={n.slot}
                                    className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--accent)]"
                                    onClick={() => onOpenCountry?.(n.slot)}
                                    title={`Open the ${n.name} dossier`}
                                    aria-label={`Open the ${n.name} dossier`}
                                >
                                    <Flag iso={n.iso} className="w-[18px] h-[12px] block" />
                                </button>
                            ))}
                        </span>
                    </>
                ),
                action: (
                    <button type="button" className={cn(button(), ACTION)} onClick={() => onOpenPanel?.("diplomacy")}>
                        War Board
                    </button>
                ),
                dismissLabel: "Dismiss the war alert",
                onDismiss: () => drop(warKey),
            },
        ]);
    }

    // Leaders still in the bunker once the war is over: the standing offer to bring them home.
    if (lead && !lead.atWar && lead.sheltered > 0 && lead.mode !== "release" && !dismissed["lead:home"])
        cards.push([
            "lead:home",
            {
                tone: "warn",
                icon: "crown",
                title: "Leadership is sheltered",
                body: "Your leaders are buttoned up in the bunker. Release them to restore full command.",
                action: (
                    <button
                        type="button"
                        className={cn(button(), ACTION)}
                        disabled={!lead.hasAirstrip}
                        onClick={() => act(api.releaseLeadership)}
                        title="Fly sheltered leaders back out to your cities."
                    >
                        Release
                    </button>
                ),
                dismissLabel: "Dismiss the leadership alert",
                onDismiss: () => drop("lead:home"),
            },
        ]);

    // Grace: the opening ceasefire counting down, then the one notice that it is over.
    if (graceOn && !dismissed["grace"])
        cards.push([
            "grace",
            {
                tone: "warn",
                icon: "shield",
                title: "Grace period",
                body: (
                    <>
                        No power can declare war yet.{" "}
                        <span className="font-mono tabular-nums text-text">{formatHms(graceLeft)}</span> left to build
                        in peace.
                    </>
                ),
                dismissLabel: "Dismiss the grace countdown",
                onDismiss: () => drop("grace"),
            },
        ]);
    else if (graceEnded && !dismissed["grace-end"])
        cards.push([
            "grace-end",
            {
                tone: "warn",
                icon: "shield",
                title: "Grace period ended",
                body: "Any power can now declare war.",
                dismissLabel: "Dismiss the grace notice",
                onDismiss: () => drop("grace-end"),
            },
        ]);

    if ((!cards.length && !putAway) || !me) return null;
    const room = roomy ? max : 1;
    // With room for one card, it carries the button of the card that was put away.
    if (putAway && room === 1 && cards.length)
        cards[0][1].action = (
            <>
                {cards[0][1].action}
                {shelterButton}
            </>
        );
    const folded = cards.length - room;
    const shown = unfolded ? cards : cards.slice(0, room);
    // GameView owns the lane this sits in, so the stack only sizes itself.
    return (
        <div className="flex flex-col gap-2 w-full max-w-[540px]" aria-label="Alerts">
            {putAway && (room > 1 || !cards.length) && (
                <div className="self-center flex items-center gap-2 h-9 pl-3 pr-1 db-cut border border-line bg-panel pointer-events-auto">
                    <Icon name="crown" size={16} />
                    <span className="text-[13px] font-medium">Leaders Exposed</span>
                    {shelterButton}
                </div>
            )}
            {shown.map(([key, props], i) => (
                <Alert
                    key={key}
                    {...props}
                    through={picking}
                    more={
                        folded > 0 &&
                        i === room - 1 && (
                            <button
                                type="button"
                                className="flex-none h-7 px-2 text-[12px] font-medium text-dim whitespace-nowrap transition-colors duration-[var(--dur-fast)] hover:text-text"
                                onClick={() => setUnfolded((v) => !v)}
                                aria-expanded={unfolded}
                                title={unfolded ? "Show fewer alerts" : "Show every alert"}
                            >
                                {unfolded ? "Show Fewer" : `${folded} More`}
                            </button>
                        )
                    }
                />
            ))}
        </div>
    );
}
