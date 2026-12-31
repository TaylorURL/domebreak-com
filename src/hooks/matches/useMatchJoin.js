// Joins an online match, retries a failed join, and clears a failed one away.
import {connectMatch} from "../../services/matches/GameClientService.js";
import {fetchStats} from "../../services/accounts/AccountService.js";

export function useMatchJoin({
    data,
    accountProfile,
    settings,
    setAccountStats,
    netClient,
    setNetClient,
    netStatus,
    setNetStatus,
    setNetError,
    setNetMessage,
    retryLobbyRef,
    setLobbyId,
    setWorld,
    setBelligerents,
    setProfile,
    setGlobe,
    setSession,
    setScreen,
    setOverlay,
    setRequiredVersion,
    setUpdatePrompt,
}) {
    // Starts the match when this player hosts it, and otherwise connects to the host. A failure stays on
    // screen in NetErrorOverlay with its details, instead of quietly returning to the menu.
    const joinMatch = async (lobby) => {
        if (netClient || netStatus === "connecting") return;
        retryLobbyRef.current = lobby;
        setNetStatus("connecting");
        setNetError(null);
        try {
            const client = await connectMatch({
                lobby,
                meId: accountProfile?.id,
                data,
                onRejoin: (trying) => setNetStatus(trying ? "rejoining" : null),
                onOver: () => fetchStats().then((stats) => stats && setAccountStats(stats)),
                onClose: (why, details) => {
                    if (why === "lost") {
                        setNetStatus("lost");
                        setNetError(details || null);
                    }
                },
            });
            setNetClient(client);
            setNetStatus(null);
            setNetError(null);
            setWorld(client.world);
            setBelligerents(client.world.nations.map((n) => n.iso));
            setProfile({
                name: accountProfile?.username || "Commander",
                iso: client.world.nations.find((n) => n.slot === client.slot)?.iso,
            });
            setGlobe(settings.globe);
            setSession((s) => s + 1);
            setScreen("playing");
            setOverlay(null);
        } catch (e) {
            if (e?.code === "version") {
                // Outdated build: show the update prompt over a clean menu, not the error overlay.
                setRequiredVersion(e.required || null);
                setNetStatus(null);
                setNetError(null);
                retryLobbyRef.current = null;
                setLobbyId(null);
                setUpdatePrompt(true);
                setScreen("menu");
                return;
            }
            console.warn("match connect failed", e);
            const detail = [
                e?.details,
                `lobby: ${lobby?.id || "(none)"}`,
                `hosting: ${lobby?.host === accountProfile?.id ? "yes" : "no"}`,
                `error: ${e?.message || String(e)}`,
            ]
                .filter(Boolean)
                .join("\n");
            setNetMessage(
                lobby?.host === accountProfile?.id
                    ? "This match could not be started on your computer."
                    : e?.code === "host-version"
                      ? `The player hosting this match is on v${e.required}. Everyone needs the same version.`
                      : "Couldn't reach the player hosting this match. A strict router or firewall on either side can block the connection.",
            );
            setNetStatus("failed");
            setNetError(detail);
        }
    };

    // Tries the same lobby again, hiding the overlay so "connecting" shows meanwhile.
    const retryJoinMatch = () => {
        const lobby = retryLobbyRef.current;
        if (!lobby) return dismissNetError();
        setNetError(null);
        setNetStatus(null);
        void joinMatch(lobby);
    };

    // Closes the error overlay and returns to the menu with all online match state cleared.
    const dismissNetError = () => {
        if (netClient) {
            void netClient.close();
            setNetClient(null);
        }
        retryLobbyRef.current = null;
        setNetStatus(null);
        setNetError(null);
        setLobbyId(null);
        setOverlay(null);
        setWorld(null);
        setScreen("menu");
    };

    return {joinMatch, retryJoinMatch, dismissNetError};
}
