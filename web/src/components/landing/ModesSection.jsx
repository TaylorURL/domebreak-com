import {Cpu, Pause, UserRound} from "lucide-react";
import {GAME_SPEEDS, NEUTRAL} from "@game/constants/games/GameConstants.js";
import {HARD_MAX_PLAYERS, RECONNECT_GRACE_S} from "@game/constants/matches/MatchConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";

const MODES = [
    {
        name: "Solo",
        rivals: `Up to ${NEUTRAL.maxActive - 1} rivals run by the computer`,
        rivalsMore: "Each one builds its own economy and its own defenses.",
        seats: NEUTRAL.maxActive,
        Rival: Cpu,
        speeds: GAME_SPEEDS,
        clock: "Pause and change speed",
        clockMore: `Stop any time, or run from ${GAME_SPEEDS[0]}x to ${GAME_SPEEDS[GAME_SPEEDS.length - 1]}x.`,
        rows: [
            ["Start", "New Game, Continue or Load Game"],
            ["Leave", "Save and come back to it"],
            ["Runs on", "Your own computer"],
        ],
    },
    {
        name: "Online",
        rivals: `Up to ${HARD_MAX_PLAYERS} players in one match`,
        rivalsMore: "Powers run by the computer fill in for missing players.",
        seats: HARD_MAX_PLAYERS,
        Rival: UserRound,
        speeds: [1],
        clock: "Real time for everyone",
        clockMore: "There is no pause and no change of speed.",
        rows: [
            ["Start", "A lobby, with parties and friends"],
            ["Leave", `${RECONNECT_GRACE_S} seconds to reconnect, then the computer takes your nation`],
            ["Runs on", "One player's computer, so players in a match can see each other's IP addresses"],
        ],
    },
];

function Seats({count, Rival}) {
    return (
        <div aria-hidden className="db-seats">
            {Array.from({length: count}, (_, i) => {
                const Icon = i ? Rival : UserRound;
                return (
                    <span key={i} className={cn("db-seat", !i && "is-you")}>
                        <Icon size={18} strokeWidth={2.2} />
                    </span>
                );
            })}
        </div>
    );
}

// The game's speed control, with only what the mode allows lit.
function Speeds({allowed}) {
    const pausable = allowed.length > 1;
    return (
        <div aria-hidden className="db-speeds">
            <span className={cn(!pausable && "is-off")}>
                <Pause size={16} fill="currentColor" strokeWidth={0} />
            </span>
            {GAME_SPEEDS.map((s) => (
                <span key={s} className={cn(s === 1 && "is-now", !allowed.includes(s) && "is-off")}>
                    {s}x
                </span>
            ))}
        </div>
    );
}

export default function ModesSection() {
    return (
        <section id="play" className="db-section">
            <h2 className="db-h2">Solo And Online</h2>
            <p className="db-lede">The same map and units in both, on one free account.</p>
            <div className="db-modes">
                {MODES.map((m) => (
                    <article key={m.name} className="db-mode db-cut">
                        <h3 className="db-mode-name">{m.name}</h3>
                        <Seats count={m.seats} Rival={m.Rival} />
                        <p className="db-mode-lead">{m.rivals}</p>
                        <p className="db-mode-more">{m.rivalsMore}</p>
                        <Speeds allowed={m.speeds} />
                        <p className="db-mode-lead">{m.clock}</p>
                        <p className="db-mode-more">{m.clockMore}</p>
                        <dl className="db-mode-rows">
                            {m.rows.map(([k, v]) => (
                                <div key={k}>
                                    <dt>{k}</dt>
                                    <dd>{v}</dd>
                                </div>
                            ))}
                        </dl>
                    </article>
                ))}
            </div>
        </section>
    );
}
