import {useEffect, useRef, useState} from "react";
import {atWar, leadershipStatus} from "../../../../models/worlds/World.js";
import {DIPLOMACY} from "../../../../constants/games/GameConstants.js";
import Flag from "../../../../components/icons/Flag.jsx";
import Icon from "../../../../components/icons/Icon.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {button} from "../../../../constants/styles/VariantConstants.js";
import {plural} from "../../../../utils/formatting/FormatUtility.js";

// How long the end-of-grace card stays up before it retires itself.
const GRACE_END_MS = 6000;

// hh:mm:ss countdown, fixed width so the seconds tick without the label moving.
function formatHms(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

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
function Alert({tone, icon, title, body, action, onDismiss, dismissLabel}) {
    return (
        <div
            className={cn(
                "relative flex items-center gap-3 pl-[14px] pr-2 py-[9px] bg-panel border rounded-lg pointer-events-auto motion-safe:animate-[dbPop_200ms_var(--ease-out)]",
                tone === "danger" ? "border-red" : "border-line-2",
            )}
            role={tone === "danger" ? "alert" : "status"}
            aria-live={tone === "danger" ? "assertive" : "polite"}
        >
            <Icon name={icon} size={20} className={cn("flex-none", tone === "danger" ? "text-red" : "text-text")} />
            <div className="flex-1 min-w-0">
                <b className="block text-[13px] font-semibold leading-tight">{title}</b>
                <span className="block mt-[2px] text-[12px] leading-snug text-dim">{body}</span>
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

// What is left of the leadership card once it is dismissed: the order that saves the player's leaders stays one
// click away for as long as they are exposed.
function ShelterLine({children}) {
    return (
        <div className="self-center flex items-center gap-3 pl-[14px] pr-2 py-[6px] bg-panel border border-line-2 rounded-lg pointer-events-auto">
            <Icon name="crown" size={16} className="flex-none text-text" />
            <span className="text-[13px]">Leadership is exposed</span>
            {children}
        </div>
    );
}

// A card leaves when its problem ends or the player dismisses it. A dismissal lasts only as long as the problem
// it was for, so the next one always shows.
export default function AlertStack({world, api, mySlot, onOpenPanel, onOpenCountry, flash}) {
    const [dismissed, setDismissed] = useState({});
    const drop = (...keys) => setDismissed((d) => ({...d, ...Object.fromEntries(keys.map((k) => [k, true]))}));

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

    // Dismissed enemy by enemy, so a fresh declaration raises the card again.
    const warKeys = enemies.map((n) => `war:${n.slot}`);
    const leadKey = !lead
        ? null
        : lead.atWar && lead.exposed && lead.mode !== "shelter"
          ? "lead:exposed"
          : !lead.atWar && lead.sheltered > 0 && lead.mode !== "release"
            ? "lead:home"
            : null;
    const current = [...warKeys, leadKey, graceOn && "grace"].filter(Boolean).join();
    useEffect(() => {
        const keep = new Set(current.split(","));
        setDismissed((d) => {
            const left = Object.keys(d).filter((k) => keep.has(k));
            return left.length === Object.keys(d).length ? d : Object.fromEntries(left.map((k) => [k, true]));
        });
    }, [current]);

    if (warKeys.some((k) => !dismissed[k])) {
        cards.push(
            <Alert
                key="war"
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
                onDismiss={() => drop(...warKeys)}
            />,
        );
    }

    // Leadership. Exposed during a war is the alarm; sheltered in peacetime is
    // the standing offer to bring them home.
    if (lead) {
        const exposed = leadKey === "lead:exposed";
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
        const shelter = (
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
        );
        if (exposed && dismissed[leadKey]) cards.push(<ShelterLine key={leadKey}>{shelter}</ShelterLine>);
        else if (leadKey && !dismissed[leadKey]) {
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
                            shelter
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
    } else if (graceEnded) {
        cards.push(
            <Alert
                key="grace-end"
                tone="warn"
                icon="shield"
                title="Grace period ended"
                body="Any power can now declare war."
                dismissLabel="Dismiss the grace notice"
                onDismiss={() => setGraceEnded(false)}
            />,
        );
    }

    if (!cards.length || !me) return null;
    // GameView owns the lane this sits in, clear of the tracker and the selection card, so the stack
    // only sizes itself.
    return (
        <div className="flex flex-col gap-[6px] w-[520px] max-w-full" aria-label="Alerts">
            {cards}
        </div>
    );
}
