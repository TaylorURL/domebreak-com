import {cloneElement, useEffect, useRef, useState} from "react";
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
function Alert({tone, icon, title, body, flags, action, onDismiss, dismissLabel, pager}) {
    const danger = tone === "danger";
    return (
        <div
            className="relative flex items-center gap-3 min-h-[46px] pl-4 pr-2 py-[7px] bg-panel border-b border-line pointer-events-auto motion-safe:animate-[dbRowIn_160ms_var(--ease-out)]"
            role={danger ? "alert" : "status"}
            aria-live={danger ? "assertive" : "polite"}
        >
            <i
                className={cn("absolute left-0 inset-y-0 w-[3px]", danger ? "bg-red" : "bg-accent")}
                aria-hidden="true"
            />
            <Icon name={icon} size={20} className={cn("flex-none", danger ? "text-red" : "text-text")} />
            <div className="flex-1 min-w-0 text-[13px] leading-[17px]">
                <b className="mr-2 font-cond text-[15px] font-semibold">{title}</b>
                <span className="text-dim">{body}</span>
            </div>
            {flags}
            {action}
            {pager}
            <button
                type="button"
                className="flex-none grid place-items-center w-7 h-7 text-faint transition-colors duration-[var(--dur-fast)] hover:text-text"
                onClick={onDismiss}
                title={dismissLabel}
                aria-label={dismissLabel}
            >
                <Icon name="close" size={13} />
            </button>
        </div>
    );
}

// One alert at a time with a count of the rest. Exposed leaders keep a line of their own above it, since that is
// the one alert with something to do right now. An alert leaves when its problem ends or the player dismisses it.
export default function AlertStack({world, api, mySlot, onOpenPanel, onOpenCountry, flash}) {
    const [dismissed, setDismissed] = useState({});
    const [at, setAt] = useState(0);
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
    let urgent = null;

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
                body={`${nameList(enemies.map((n) => n.name))} ${enemies.length === 1 ? "is" : "are"} at war with you.`}
                flags={
                    <span className="flex-none flex gap-[6px]">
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
            const card = (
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
                />
            );
            if (exposed) urgent = card;
            else cards.push(card);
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

    if ((!cards.length && !urgent) || !me) return null;
    const shown = cards.length ? at % cards.length : 0;
    const pager = cards.length > 1 && (
        <button
            type="button"
            className="flex-none flex items-center gap-1 h-7 px-1 font-mono text-[12px] tabular-nums text-dim transition-colors duration-[var(--dur-fast)] hover:text-text"
            onClick={() => setAt((shown + 1) % cards.length)}
            aria-label={`Alert ${shown + 1} of ${cards.length}. Show the next one`}
        >
            {shown + 1} of {cards.length}
            <Icon name="chevron-down" size={14} className="-rotate-90" />
        </button>
    );
    return (
        <div aria-label="Alerts">
            {urgent}
            {cards.length > 0 && cloneElement(cards[shown], {pager})}
        </div>
    );
}
