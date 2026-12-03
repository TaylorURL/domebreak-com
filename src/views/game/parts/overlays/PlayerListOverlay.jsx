import Flag from "../../../../components/icons/Flag.jsx";
import {overlay, card, menuTitle, iconButton} from "../../../../constants/styles/VariantConstants.js";
import Icon from "../../../../components/icons/Icon.jsx";
import Standing from "../../../../ui/screens/Standing.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {fmtGdp, fmtPop} from "../../../../utils/formatting/FormatUtility.js";
import {useRoster} from "../../../../hooks/rosters/useRoster.js";
import PopTrend from "../../../../components/stats/PopTrend.jsx";
import {gdpOf, populationOf, populationTrendOf} from "../../../../models/worlds/World.js";

// In-game scoreboard. Hold Tab to reveal, release to hide (Esc or ✕ also
// close). Every active power in the match — including eliminated ones,
// shown ghosted with an "Eliminated" tag — with flag, country, seat
// (You / online commander / AI), holdings and standing at a glance. Reads
// engine queries only; never mutates. In multiplayer the netClient's roster
// supplies each human's username; AI seats stay labelled AI in both single-
// and multi-player.
//
// The Power column takes whatever the fixed figure columns leave, and the
// Commander column only what its seat tag and name need, so a full nation
// name fits beside its flag.
export default function PlayerListOverlay({world, mySlot, players, onOpenCountry, onClose}) {
    const {usernameOf, isHuman} = useRoster(players);

    const me = world.nations.find((n) => n.slot === mySlot);
    const roster = world.nations.filter((n) => n.active !== false);

    const cityCount = {},
        forceCount = {};
    for (const c of world.cities) if (c.alive) cityCount[c.slot] = (cityCount[c.slot] || 0) + 1;
    for (const u of world.units) if (u.hp > 0) forceCount[u.slot] = (forceCount[u.slot] || 0) + 1;
    const citiesOf = (slot) => cityCount[slot] || 0;
    const forcesOf = (slot) => forceCount[slot] || 0;

    // Alive first, then more cities, then higher GDP — same rank ordering the
    // Diplomacy screen uses.
    const standings = [...roster].sort(
        (a, b) =>
            b.alive - a.alive || citiesOf(b.slot) - citiesOf(a.slot) || gdpOf(world, b.slot) - gdpOf(world, a.slot),
    );

    // An eliminated power is out of the war whatever it was to you, so it says
    // that rather than its last standing.
    const relOf = (n) => {
        if (n.slot === mySlot) return "self";
        if (!n.alive) return "eliminated";
        const r = me?.relations[n.slot];
        return r === "war" ? "war" : r === "ally" ? "ally" : "peace";
    };
    // The seat tag says who commands a power; the name beside it is only for a
    // human other than you, since the tag already reads "You" on your own row.
    const seatOf = (n) => {
        if (n.slot === mySlot) return {label: "You", cls: "bg-accent-fill border-accent-fill text-accent-ink"};
        if (isHuman(n.slot)) return {label: "Player", cls: "text-text border-line-2"};
        return {label: "AI", cls: ""};
    };
    const commanderOf = (n) => {
        if (n.slot !== mySlot && isHuman(n.slot)) return usernameOf.get(n.slot) || "Commander";
        return null;
    };

    const rowGrid =
        "grid grid-cols-[28px_minmax(200px,1fr)_minmax(96px,max-content)_56px_60px_76px_76px_96px] items-center gap-3 px-[14px] py-[10px] border-b border-hair";

    return (
        <div className={overlay({placement: "center"})} onClick={onClose}>
            <div
                className={cn(card(), "db-card-scroll w-[min(960px,96vw)] max-h-[86vh] overflow-y-auto text-left")}
                role="dialog"
                aria-modal="true"
                aria-labelledby="db-players-title"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="db-card-head">
                    <div>
                        <div className={menuTitle({sm: true})} id="db-players-title">
                            Players
                        </div>
                        <div className="text-[12px] text-dim mt-1.5">
                            Every active power in this match. Release Tab to close.
                        </div>
                    </div>
                    <button
                        className={iconButton()}
                        onClick={onClose}
                        title="Close (Esc)"
                        aria-label="Close player list"
                    >
                        <Icon name="close" size={15} />
                    </button>
                </div>
                <div role="table" aria-label="Players in this match">
                    <div
                        className={cn(
                            rowGrid,
                            "sticky top-0 z-[1] bg-panel-solid border-b border-line text-[11px] font-medium text-faint",
                        )}
                        role="row"
                    >
                        <span className="text-right" role="columnheader">
                            #
                        </span>
                        <span role="columnheader">Power</span>
                        <span role="columnheader">Commander</span>
                        <span className="text-right" role="columnheader">
                            Cities
                        </span>
                        <span className="text-right" role="columnheader">
                            Forces
                        </span>
                        <span className="text-right" role="columnheader">
                            Pop
                        </span>
                        <span className="text-right" role="columnheader">
                            GDP
                        </span>
                        <span role="columnheader">Standing</span>
                    </div>
                    {standings.map((n, i) => {
                        const isMe = n.slot === mySlot;
                        const r = relOf(n);
                        const s = seatOf(n);
                        const cmd = commanderOf(n);
                        const open = onOpenCountry ? () => onOpenCountry(n.slot) : undefined;
                        const pop = n.alive ? populationOf(world, n.slot) : 0;
                        return (
                            <div
                                key={n.slot}
                                className={cn(
                                    rowGrid,
                                    !n.alive && "opacity-50",
                                    isMe && "bg-accent-soft",
                                    open && "cursor-pointer hover:bg-[rgba(255,255,255,0.03)]",
                                )}
                                role={open ? "button" : "row"}
                                tabIndex={open ? 0 : undefined}
                                aria-current={isMe ? "true" : undefined}
                                aria-label={open ? `Open ${n.name} dossier` : undefined}
                                onClick={open}
                                onKeyDown={
                                    open
                                        ? (e) => {
                                              if (e.key === "Enter" || e.key === " ") {
                                                  e.preventDefault();
                                                  open();
                                              }
                                          }
                                        : undefined
                                }
                            >
                                <span className="text-right font-mono text-xs text-faint" role="cell">
                                    {i + 1}
                                </span>
                                <span className="flex items-center gap-[11px] min-w-0" role="rowheader">
                                    <span className="flex-none w-[30px] h-[20px] grid place-items-center overflow-hidden border border-line [&>*]:w-full [&>*]:h-full [&>*]:object-cover">
                                        <Flag iso={n.iso} />
                                    </span>
                                    <b className="font-semibold text-[13px] whitespace-nowrap overflow-hidden text-ellipsis">
                                        {n.name}
                                    </b>
                                </span>
                                <span className="flex items-center gap-[8px] min-w-0" role="cell">
                                    <span
                                        className={cn(
                                            "inline-block px-[8px] py-[2px] text-[10.5px] font-medium border border-line rounded-none text-dim whitespace-nowrap",
                                            s.cls,
                                        )}
                                    >
                                        {s.label}
                                    </span>
                                    {cmd && (
                                        <span className="text-[11.5px] text-dim whitespace-nowrap overflow-hidden text-ellipsis">
                                            {cmd}
                                        </span>
                                    )}
                                </span>
                                <span className="text-right font-mono text-xs" role="cell">
                                    {n.alive ? citiesOf(n.slot) : "—"}
                                </span>
                                <span className="text-right font-mono text-xs" role="cell">
                                    {n.alive ? forcesOf(n.slot) : "—"}
                                </span>
                                <span
                                    className="text-right font-mono text-xs inline-flex items-center justify-end gap-[3px]"
                                    role="cell"
                                >
                                    {n.alive ? fmtPop(pop) : "—"}
                                    {n.alive && (
                                        <PopTrend
                                            rate={populationTrendOf(world, n.slot)}
                                            base={pop}
                                            className="text-[9px]"
                                        />
                                    )}
                                </span>
                                <span className="text-right font-mono text-xs" role="cell">
                                    {n.alive ? fmtGdp(gdpOf(world, n.slot)) : "—"}
                                </span>
                                <span role="cell">
                                    <Standing rel={r} />
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
