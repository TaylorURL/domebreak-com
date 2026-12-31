import {useEffect, useMemo, useRef, useState} from "react";
import StartMenuView from "./views/menus/StartMenuView.jsx";
import NewGameView from "./views/menus/NewGameView.jsx";
import NewGameRulesView from "./views/menus/NewGameRulesView.jsx";
import GameView from "./views/games/GameView.jsx";
import ErrorBoundary from "./components/app-shell/ErrorBoundary.jsx";
import PauseMenu from "./components/menus/PauseMenu.jsx";
import SettingsPanel from "./components/menus/SettingsPanel.jsx";
import SaveLoadPanel from "./components/menus/SaveLoadPanel.jsx";
import LoginView from "./views/accounts/LoginView.jsx";
import SplashView from "./views/menus/SplashView.jsx";
import AttractSim from "./components/menus/AttractSim.jsx";
import {loadGameData} from "./services/games/GameDataService.js";
import {DEFAULT_RULES, normalizeRules} from "./models/games/GameRules.js";
import {loadSettings, saveSettings} from "./services/settings/SettingsService.js";
import {resolveKeys} from "./utils/keybindings/KeybindingUtility.js";
import {applyAudioSettings, initAudio} from "./services/audio/AudioService.js";
import {AUTOSAVE, hasContinue} from "./services/saves/SaveService.js";
import {signOut} from "./services/accounts/AccountService.js";
import MeBadge from "./components/profiles/MeBadge.jsx";
import TitleBarDrag from "./components/app-shell/TitleBarDrag.jsx";
import SearchingView from "./views/lobbies/SearchingView.jsx";
import LobbyView from "./views/lobbies/LobbyView.jsx";
import NetErrorOverlay from "./components/connections/NetErrorOverlay.jsx";
import UpdateOverlay from "./components/updates/UpdateOverlay.jsx";
import {usePresence} from "./hooks/presence/usePresence.js";
import {useParty} from "./hooks/parties/useParty.js";
import {useAccountSync} from "./hooks/accounts/useAccountSync.js";
import {useGameControls} from "./hooks/games/useGameControls.js";
import {useWorldBackdrop} from "./hooks/maps/useWorldBackdrop.js";
import {useMatchJoin} from "./hooks/matches/useMatchJoin.js";
import {useUpdatePrompt} from "./hooks/updates/useUpdatePrompt.js";

export default function App() {
    const [screen, setScreen] = useState("menu");
    const [overlay, setOverlay] = useState(null);
    const [saveMode, setSaveMode] = useState("save");
    const [world, setWorld] = useState(null);
    const [session, setSession] = useState(0);
    const [belligerents, setBelligerents] = useState([]);
    const [settings, setSettings] = useState(loadSettings());
    const [globe, setGlobe] = useState(loadSettings().globe);
    const [data, setData] = useState(null);
    const [profile, setProfile] = useState({name: "Commander", iso: "US"});
    const [splashDone, setSplashDone] = useState(false);
    // Nation chosen on NewGameView, carried into the rules step. Cleared when the
    // rules step is exited (back or Start War).
    const [newGameIso, setNewGameIso] = useState(null);
    // Last-authored SP rules — seeded from settings, remembered across the
    // menu so the next New Game doesn't start from cold defaults.
    const [spRules, setSpRules] = useState(() => normalizeRules(loadSettings().rules ?? DEFAULT_RULES));
    // Online play: current lobby room and the live match connection.
    const [lobbyId, setLobbyId] = useState(null);
    // True while the search screen is watching a party's public queue (the party
    // is already enrolled by db-party, so the search screen must not re-enqueue).
    const [partySearch, setPartySearch] = useState(false);
    const [netClient, setNetClient] = useState(null);
    const [netStatus, setNetStatus] = useState(null); // null | "connecting" | "rejoining" | "failed" | "lost"
    // The technical details NetErrorOverlay shows when a connection fails or drops, so a player can copy them
    // into a bug report.
    const [netError, setNetError] = useState(null);
    // What NetErrorOverlay tells the player to do about a failed join.
    const [netMessage, setNetMessage] = useState(null);
    // The lobby the last join attempt targeted — held so the failure overlay's
    // Retry button can re-invoke joinMatch with the same lobby.
    const retryLobbyRef = useRef(null);
    const {
        updateAvailable,
        latestVersion,
        currentVersion,
        updatePrompt,
        setUpdatePrompt,
        requiredVersion,
        setRequiredVersion,
        forceUpdate,
        dismissUpdate,
        openUpdate,
    } = useUpdatePrompt(screen);
    // Honor both the OS motion preference and the in-game toggle.
    const reduceMotion =
        settings.reduceMotion ||
        (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    // CSS animations only see the OS setting, so the in-game reduce-motion setting is also put on the
    // root element for the CSS to check.
    useEffect(() => {
        const root = document.documentElement;
        if (reduceMotion) root.dataset.reduceMotion = "true";
        else delete root.dataset.reduceMotion;
    }, [reduceMotion]);
    // Key bindings with defaults filled in. Memoized so GameView's key listeners only reattach when a
    // binding changes, not on every game tick.
    const keys = useMemo(() => resolveKeys(settings.keys), [settings.keys]);

    // Account/auth surface — named distinctly from `profile` above (the
    // in-game nation profile) to avoid collision.
    const [authStatus, setAuthStatus] = useState("loading"); // loading | signedOut | signedIn
    const [accountProfile, setAccountProfile] = useState(null);
    const [accountStats, setAccountStats] = useState(null);
    // When the current game started, and whether its result was already reported, so a game is never
    // reported twice.
    const wallStartedAtRef = useRef(null);
    const reportedRef = useRef(false);
    // Who's online, for the Multiplayer menu count and the Friends panel. This player's activity is shared so
    // friends see what they're doing. Starts only once signed in.
    const presenceActivity =
        authStatus !== "signedIn"
            ? null
            : screen === "playing"
              ? netClient
                  ? "multi"
                  : "single"
              : screen === "lobby"
                ? "lobby"
                : screen === "searching"
                  ? "searching"
                  : "menu";
    // The signed-in player's party (create / join / launch), kept live. Its
    // open+joinable summary rides along in presence so friends can see and join.
    const partyHook = useParty(authStatus === "signedIn");
    const {party, members: partyMembers} = partyHook;
    const partyInfo =
        party && party.status === "open"
            ? {
                  id: party.id,
                  join_mode: party.join_mode,
                  seats: partyMembers.length,
                  max: party.max_seats,
                  leaderName: partyMembers.find((m) => m.is_leader)?.username || null,
              }
            : null;
    const {count: onlineCount, byId: presence} = usePresence(authStatus === "signedIn", presenceActivity, partyInfo);

    // When the leader launches, send each member to the lobby (private match) or the search screen
    // (public queue, already joined).
    useEffect(() => {
        if (!party || party.status !== "launching") return;
        if (screen === "playing" || screen === "lobby") return;
        if (party.lobby_id) {
            setLobbyId(party.lobby_id);
            setScreen("lobby");
        } else {
            setPartySearch(true);
            setScreen("searching");
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [party?.status, party?.lobby_id]);

    useEffect(() => {
        loadGameData()
            .then(setData)
            .catch(() => {});
        initAudio(loadSettings());
    }, []);

    const changeAvatar = useAccountSync({authStatus, setAuthStatus, setAccountProfile, setAccountStats, screen});
    const changeSettings = (s) => {
        setSettings(s);
        // Starting a game saves its rules without updating `settings`, so the stored rules are kept here.
        saveSettings({...s, rules: loadSettings().rules});
        setGlobe(s.globe);
        applyAudioSettings(s);
    };

    const {backdrop, countryLabels} = useWorldBackdrop({data, belligerents, world});

    const {onStart, onLoadSlot, onContinue, doSave, pause, resume, onGameEnd, quitToMenu} = useGameControls({
        data,
        accountProfile,
        settings,
        spRules,
        setSpRules,
        world,
        setWorld,
        belligerents,
        setBelligerents,
        profile,
        setProfile,
        setGlobe,
        setSession,
        setScreen,
        setOverlay,
        netClient,
        setNetClient,
        setNetStatus,
        setNetError,
        retryLobbyRef,
        setLobbyId,
        wallStartedAtRef,
        reportedRef,
        setAccountStats,
    });
    const {joinMatch, retryJoinMatch, dismissNetError} = useMatchJoin({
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
    });

    useEffect(() => {
        if (screen !== "playing" || netClient) return; // online matches are not saved
        const t = setInterval(() => {
            if (world && !world.over) doSave(AUTOSAVE);
        }, 60000);
        return () => clearInterval(t);
    }, [screen, world, netClient, doSave]);

    const closeOverlay = () => setOverlay(screen === "playing" ? "pause" : null);

    // The live attract war plays behind login and menu — never during a real
    // game, never under reduced motion (the static backdrop stands in).
    const attractOn = data && !reduceMotion && (authStatus !== "signedIn" || screen === "menu");
    // On the main menu the chrome sits in a left rail, so nudge the globe's
    // projection center rightward to keep it clear of the console.
    const attract = attractOn ? (
        <AttractSim data={data} framed={authStatus === "signedIn" && screen === "menu"} />
    ) : null;
    const splash = !splashDone && <SplashView reduceMotion={reduceMotion} onDone={() => setSplashDone(true)} />;

    // Auth gates every screen below. Loading shows a minimal splash; signed-out
    // renders the login gate in place of everything else.
    if (authStatus === "loading") {
        return (
            <div className="relative z-[1] flex flex-col h-full">
                <TitleBarDrag />
                {splash}
                <div className="absolute inset-0 grid place-items-center bg-bg">
                    <span className="text-[13px] text-dim animate-[dbRowIn_400ms_var(--ease-out)_both]">
                        Connecting…
                    </span>
                </div>
            </div>
        );
    }
    if (authStatus === "signedOut") {
        return (
            <div className="relative z-[1] flex flex-col h-full">
                <TitleBarDrag />
                {attract}
                <LoginView />
                {splash}
            </div>
        );
    }

    return (
        <div className="relative z-[1] flex flex-col h-full">
            {/* In a match the status strip has its own drag area; a full-width one would block the speed
                buttons. */}
            {screen !== "playing" && <TitleBarDrag />}
            {attract}
            {splash}
            {screen !== "playing" && (
                <MeBadge
                    profile={accountProfile}
                    stats={accountStats}
                    onSignOut={signOut}
                    onSetAvatar={changeAvatar}
                    presence={presence}
                    partyCtl={partyHook}
                />
            )}
            {screen === "menu" && (
                <StartMenuView
                    canContinue={hasContinue()}
                    onNew={() => setScreen("newgame")}
                    onContinue={onContinue}
                    onPlay={() => (updateAvailable ? setUpdatePrompt(true) : setScreen("searching"))}
                    onLoad={() => {
                        setSaveMode("load");
                        setOverlay("saveload");
                    }}
                    onSettings={() => setOverlay("settings")}
                    profile={accountProfile}
                    stats={accountStats}
                    onSignOut={signOut}
                    onlineCount={onlineCount}
                    updateAvailable={updateAvailable}
                    latestVersion={latestVersion}
                    onUpdate={openUpdate}
                />
            )}
            {screen === "newgame" && (
                <NewGameView
                    data={data}
                    settings={settings}
                    onStart={(iso) => {
                        setNewGameIso(iso);
                        setScreen("newgame-rules");
                    }}
                    onBack={() => setScreen("menu")}
                />
            )}
            {screen === "newgame-rules" && newGameIso && (
                <NewGameRulesView
                    data={data}
                    iso={newGameIso}
                    initialRules={spRules}
                    onStart={(rules) => {
                        onStart(newGameIso, rules);
                        setNewGameIso(null);
                    }}
                    onBack={() => {
                        setNewGameIso(null);
                        setScreen("newgame");
                    }}
                />
            )}
            {screen === "searching" && (
                <SearchingView
                    reduceMotion={reduceMotion}
                    preQueued={partySearch}
                    onMatched={(id) => {
                        setPartySearch(false);
                        setLobbyId(id);
                        setScreen("lobby");
                    }}
                    onCancel={() => {
                        setPartySearch(false);
                        setScreen("menu");
                    }}
                />
            )}
            {screen === "lobby" && lobbyId && (
                <ErrorBoundary
                    onReset={() => {
                        setLobbyId(null);
                        setScreen("menu");
                    }}
                >
                    <LobbyView
                        lobbyId={lobbyId}
                        me={accountProfile}
                        connecting={netStatus === "connecting"}
                        data={data}
                        onLaunch={joinMatch}
                        onLeft={() => {
                            setLobbyId(null);
                            setScreen("menu");
                        }}
                    />
                </ErrorBoundary>
            )}
            {screen === "playing" && world && (
                <ErrorBoundary onReset={quitToMenu}>
                    <GameView
                        key={session}
                        world={world}
                        net={netClient}
                        globe={globe}
                        keys={keys}
                        onToggleGlobe={() => setGlobe((g) => !g)}
                        onPause={pause}
                        onLeave={quitToMenu}
                        backdrop={backdrop}
                        overlayOpen={overlay !== null}
                        labels={countryLabels}
                        onGameEnd={onGameEnd}
                        meBadge={
                            <MeBadge
                                profile={accountProfile}
                                stats={accountStats}
                                inGame
                                players={netClient?.players}
                                onSetAvatar={changeAvatar}
                                presence={presence}
                                partyCtl={partyHook}
                            />
                        }
                    />
                </ErrorBoundary>
            )}
            {netStatus === "failed" && (
                <NetErrorOverlay
                    title="Match Connect Failed"
                    message={netMessage}
                    details={netError}
                    onRetry={retryJoinMatch}
                    onDismiss={dismissNetError}
                />
            )}
            {netStatus === "rejoining" && screen === "playing" && (
                <div
                    className="fixed top-16 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-4 py-2 border border-line bg-panel-2 text-[13px] text-text"
                    role="status"
                >
                    <span className="db-led db-led-warn" />
                    Reconnecting to the match…
                </div>
            )}
            {netStatus === "lost" && screen === "playing" && (
                <NetErrorOverlay
                    title="Connection Lost"
                    message="Your link to the match dropped and could not be restored."
                    details={netError}
                    onDismiss={quitToMenu}
                />
            )}
            {(updatePrompt || forceUpdate) && (
                <UpdateOverlay
                    currentVersion={currentVersion}
                    latestVersion={latestVersion || requiredVersion}
                    forced={forceUpdate}
                    onDismiss={dismissUpdate}
                />
            )}

            {overlay === "pause" && (
                <PauseMenu
                    over={world?.over}
                    keys={keys}
                    onResume={resume}
                    onSave={() => {
                        setSaveMode("save");
                        setOverlay("saveload");
                    }}
                    onLoad={() => {
                        setSaveMode("load");
                        setOverlay("saveload");
                    }}
                    onSettings={() => setOverlay("settings")}
                    onQuit={quitToMenu}
                />
            )}
            {overlay === "settings" && (
                <SettingsPanel settings={settings} onChange={changeSettings} onClose={closeOverlay} />
            )}
            {overlay === "saveload" && (
                <SaveLoadPanel mode={saveMode} onSave={doSave} onLoad={onLoadSlot} onClose={closeOverlay} />
            )}
        </div>
    );
}
