import {useEffect, useRef, useState} from "react";
import {atWar, leadershipStatus, unitLabel} from "../../../../models/worlds/World.js";
import {DIPLOMACY} from "../../../../constants/games/GameConstants.js";
import Flag from "../../../../components/icons/Flag.jsx";
import Icon from "../../../../components/icons/Icon.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {button} from "../../../../constants/styles/VariantConstants.js";
import {inboundMissiles} from "../../../../utils/alerts/InboundMissileUtility.js";
import {plural} from "../../../../utils/formatting/FormatUtility.js";

// How long the end-of-grace card stays up before it retires itself.
const GRACE_END_MS = 6000;
// The stack never grows past three cards; anything further down waits.
const MAX_CARDS = 3;
// With missiles on the way in, the map under the stack matters more.
const MAX_UNDER_FIRE = 2;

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
function Alert({tone, icon, title, body, action, onDismiss, dismissLabel, live}) {
    return (
        <div
            className={cn(
                "relative flex items-center gap-3 pl-4 pr-3 py-[10px] db-cut border pointer-events-auto motion-safe:animate-[dbPop_200ms_var(--ease-out)]",
                live ? "bg-[#2a1316] border-red" : "bg-panel border-line",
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
            <div className="flex-1 min-w-0">
                <b className="block font-display text-[16px] font-semibold leading-tight">{title}</b>
                <span className="block mt-px text-[13px] leading-snug text-dim">{body}</span>
            </div>
            {action}
            <button
                type="button"
                className="flex-none grid place-items-center w-6 h-6 text-faint transition-colors duration-[var(--dur-fast)] hover:text-text"
                onClick={onDismiss}
                title={dismissLabel}
                aria-label={dismissLabel}
            >
                <Icon name="close" size={13} />
            </button>
        </div>
    );
}

const targetName = (t) => t.name || unitLabel(t.type);

// A card leaves when its problem ends or the player dismisses it.
export default function AlertStack({world, api, mySlot, onOpenPanel, onOpenCountry, onShow, flash, max = MAX_CARDS}) {
    const [dismissed, setDismissed] = useState({});
    const drop = (key) => setDismissed((d) => ({...d, [key]: true}));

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

    // Fire a leadership order and surface whatever the engine rejects it with.
    const act = (fn) => {
        const r = fn();
        if (r?.error) flash?.(r.error, "err");
    };

    const cards = [];

    // Missiles on their way in, with what they will hit and when. Dismissed until the sky is clear again.
    const inbound = inboundMissiles(world, mySlot);
    const clear = !inbound.length;
    useEffect(() => {
        if (clear) setDismissed((d) => (d.inbound ? {...d, inbound: false} : d));
    }, [clear]);
    if (!clear && !dismissed.inbound) {
        const first = inbound[0].target;
        const named = [...new Map(inbound.map((m) => [m.target.id, m])).values()].slice(0, 3);
        cards.push(
            <Alert
                key="inbound"
                tone="danger"
                live
                icon="alert"
                title={`${inbound.length} ${plural(inbound.length, "missile")} inbound`}
                body={named.map((m, i) => (
                    <span key={m.target.id} className="whitespace-nowrap">
                        {i > 0 && " · "}
                        {targetName(m.target)}{" "}
                        <span className="font-mono font-semibold text-text">{formatEta(m.eta)}</span>
                    </span>
                ))}
                action={
                    <button
                        type="button"
                        className={cn(button(), "flex-none h-7 px-[10px] text-[12px]")}
                        onClick={() => onShow?.(first)}
                    >
                        Show Target
                    </button>
                }
                dismissLabel="Dismiss the inbound alert"
                onDismiss={() => drop("inbound")}
            />,
        );
    }

    // War. Keyed on the enemy roll, so a fresh declaration raises the card again
    // after the last one was dismissed.
    const warKey = `war:${enemies
        .map((n) => n.slot)
        .sort((a, b) => a - b)
        .join(",")}`;
    if (enemies.length && !dismissed[warKey]) {
        cards.push(
            <Alert
                key={warKey}
                tone="danger"
                icon="alert"
                title="War declared"
                body={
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
                }
                action={
                    <button
                        type="button"
                        className={cn(button(), "flex-none h-7 px-[10px] text-[12px]")}
                        onClick={() => onOpenPanel?.("diplomacy")}
                    >
                        War Board
                    </button>
                }
                dismissLabel="Dismiss the war alert"
                onDismiss={() => drop(warKey)}
            />,
        );
    }

    // Leadership. Exposed during a war is the alarm; sheltered in peacetime is
    // the standing offer to bring them home.
    if (lead) {
        const sheltering = lead.mode === "shelter";
        const releasing = lead.mode === "release";
        const exposed = lead.atWar && lead.exposed && !sheltering;
        const homeable = !lead.atWar && lead.sheltered > 0 && !releasing;
        const where = lead.sites.length
            ? lead.sites.slice(0, 3).join(", ") +
              (lead.sites.length > 3
                  ? ` and ${lead.sites.length - 3} more ${plural(lead.sites.length - 3, "city", "cities")}`
                  : "")
            : "the field";
        const infra = !lead.hasBunker
            ? "Build a Leadership Bunker to shelter your leaders."
            : !lead.hasAirstrip
              ? "Build an Airstrip to fly the airlift."
              : null;
        const canShelter = !infra && lead.exposed;
        const leadKey = exposed ? "lead:exposed" : homeable ? "lead:home" : null;
        if (leadKey && !dismissed[leadKey]) {
            cards.push(
                <Alert
                    key={leadKey}
                    tone="warn"
                    icon="crown"
                    title={exposed ? "Leadership is exposed" : "Leadership is sheltered"}
                    body={
                        exposed
                            ? infra || `Your leaders sit in ${where}. A strike there decapitates you.`
                            : "Your leaders are buttoned up in the bunker. Release them to restore full command."
                    }
                    action={
                        exposed ? (
                            <button
                                type="button"
                                className={cn(
                                    button({variant: canShelter ? "primary" : "default"}),
                                    "flex-none h-7 px-[10px] text-[12px]",
                                )}
                                disabled={!canShelter}
                                onClick={() => act(api.shelterLeadership)}
                                title="Airlift exposed leaders into the bunker."
                            >
                                Shelter
                            </button>
                        ) : (
                            <button
                                type="button"
                                className={cn(button(), "flex-none h-7 px-[10px] text-[12px]")}
                                disabled={!lead.hasAirstrip}
                                onClick={() => act(api.releaseLeadership)}
                                title="Fly sheltered leaders back out to your cities."
                            >
                                Release
                            </button>
                        )
                    }
                    dismissLabel="Dismiss the leadership alert"
                    onDismiss={() => drop(leadKey)}
                />,
            );
        }
    }

    // Grace: the opening ceasefire counting down, then the one notice that it is over.
    if (graceOn && !dismissed["grace"]) {
        cards.push(
            <Alert
                key="grace"
                tone="warn"
                icon="shield"
                title="Grace period"
                body={
                    <>
                        No power can declare war yet.{" "}
                        <span className="font-mono tabular-nums text-text">{formatHms(graceLeft)}</span> left to build
                        in peace.
                    </>
                }
                dismissLabel="Dismiss the grace countdown"
                onDismiss={() => drop("grace")}
            />,
        );
    } else if (graceEnded && !dismissed["grace-end"]) {
        cards.push(
            <Alert
                key="grace-end"
                tone="warn"
                icon="shield"
                title="Grace period ended"
                body="Any power can now declare war."
                dismissLabel="Dismiss the grace notice"
                onDismiss={() => drop("grace-end")}
            />,
        );
    }

    if (!cards.length || !me) return null;
    // GameView owns the lane this sits in, so the stack only sizes itself.
    return (
        <div className="flex flex-col gap-2 w-full max-w-[540px]" aria-label="Alerts">
            {cards.slice(0, clear ? max : Math.min(max, MAX_UNDER_FIRE))}
        </div>
    );
}
