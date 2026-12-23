import {GAME_SPEEDS, NEUTRAL} from "@game/constants/games/GameConstants.js";
import {HARD_MAX_PLAYERS, RECONNECT_GRACE_S} from "@game/constants/matches/MatchConstants.js";

const SLOWEST = GAME_SPEEDS[0];
const FASTEST = GAME_SPEEDS[GAME_SPEEDS.length - 1];

const ROWS = [
    [
        "Rivals",
        `${NEUTRAL.minActive - 1} to ${NEUTRAL.maxActive - 1} computer-run powers, each with its own economy and defenses`,
        `Up to ${HARD_MAX_PLAYERS} commanders in one match`,
    ],
    ["Clock", `Pause any time, or run from ${SLOWEST}x to ${FASTEST}x`, "Real time for everyone, with no pause"],
    ["Getting In", "New Game, Continue or Load Game", "A live lobby, parties and friends"],
    [
        "If You Leave",
        "Save and come back to it",
        `${RECONNECT_GRACE_S} seconds to reconnect before the computer takes your nation`,
    ],
    [
        "Where It Runs",
        "On your own computer",
        "On one player's computer, so the players in a match can see each other's IP addresses",
    ],
];

export default function ModesSection() {
    return (
        <section id="play" className="db-section">
            <h2 className="db-h2">Solo And Online</h2>
            <p className="db-lede">The same map, units and rules in both. One free account covers the two of them.</p>
            <table className="db-modes">
                <thead>
                    <tr>
                        <td />
                        <th scope="col">Solo</th>
                        <th scope="col">Online</th>
                    </tr>
                </thead>
                <tbody>
                    {ROWS.map(([name, solo, online]) => (
                        <tr key={name}>
                            <th scope="row">{name}</th>
                            <td>{solo}</td>
                            <td>{online}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </section>
    );
}
