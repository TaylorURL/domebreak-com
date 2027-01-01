// Starts, loads, saves, pauses, reports and leaves a game.
import {useCallback} from "react";
import {createWorld} from "../../models/worlds/World.js";
import {buildSetup} from "../../models/games/NewGame.js";
import {normalizeRules} from "../../models/games/GameRules.js";
import {saveSettings} from "../../services/settings/SettingsService.js";
import {AUTOSAVE, listSaves, loadGame, saveGame} from "../../services/saves/SaveService.js";
import {fetchStats, reportMatch} from "../../services/accounts/AccountService.js";

export function useGameControls({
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
}) {
    const enterGame = (w, isos, prof) => {
        setWorld(w);
        setBelligerents(isos);
        setGlobe(settings.globe);
        if (prof) setProfile(prof);
        setSession((s) => s + 1);
        setScreen("playing");
        setOverlay(null);
        wallStartedAtRef.current = new Date().toISOString();
        reportedRef.current = false;
    };

    const onStart = (iso, rulesIn) => {
        if (!data) return;
        // The player's in-game name is their account username.
        const name = accountProfile?.username || "Commander";
        const rules = normalizeRules(rulesIn ?? spRules);
        // The player and up to rules.activeCount - 1 great powers are at war; every other country is neutral.
        const setup = buildSetup(data, iso, null, Math.floor(Math.random() * 1e9), {
            activeCount: rules.activeCount,
            aiPicks: rules.aiPicks,
            rules,
        });
        const w = createWorld(setup);
        // Fresh solo matches always open at 1x and paused — the commander presses
        // play to begin. In-game speed hotkeys still work once running.
        w.speed = 1;
        w.paused = true;
        w.meta = {playerIso: iso, playerName: name, belligerents: setup.belligerents};
        setSpRules(rules);
        saveSettings({...settings, rules});
        enterGame(w, setup.belligerents, {name, iso});
    };
    const onLoadSlot = (slot) => {
        const s = loadGame(slot);
        if (!s?.world) return;
        const w = s.world;
        w.paused = true; // loaded solo games resume paused so nothing advances before the player is ready
        enterGame(w, s.meta?.belligerents || w.meta?.belligerents || [], {
            name: s.meta?.playerName || "Commander",
            iso: s.meta?.playerIso,
        });
    };
    const onContinue = () => {
        const list = listSaves();
        if (list.length) onLoadSlot(list[0].slot);
    };
    const doSave = useCallback(
        (slot) => {
            if (!world) return;
            saveGame(slot, world, {
                at: Date.now(),
                playerName: profile.name,
                playerIso: profile.iso,
                gtime: Math.round(world.time),
                // "Powers" in the save list means active participants, not the 222-country
                // map roster — passive neutrals don't count.
                nations: world.nations.filter((n) => n.alive && n.active !== false).length,
                belligerents,
            });
        },
        [world, profile, belligerents],
    );
    const pause = () => {
        // Online matches never pause — the next snapshot would just overwrite it;
        // only the menu overlay opens.
        if (world && !netClient) world.paused = true;
        setOverlay("pause");
    };
    const resume = () => {
        if (world && !netClient) world.paused = false;
        setOverlay(null);
    };
    // Cheap, null-safe snapshot of the player's standing at report time — not
    // owned state, just a read of what the engine already tracks.
    const matchStatsOf = (w) => ({
        points: w.nations.find((n) => n.slot === w.mySlot)?.points ?? 0,
        citiesLeft: w.cities.filter((c) => c.slot === w.mySlot && c.alive).length,
        unitsAlive: w.units.filter((u) => u.slot === w.mySlot && u.hp > 0).length,
    });
    // Refresh the menu stats once the report actually lands — the menu can
    // render before the insert resolves, and stale numbers read as a bug.
    const reportAndRefresh = (match) =>
        reportMatch(match).then(() => fetchStats().then((stats) => stats && setAccountStats(stats)));
    const onGameEnd = ({result}) => {
        if (netClient) return; // online results are recorded by the match host
        if (!world || reportedRef.current) return;
        reportedRef.current = true;
        reportAndRefresh({
            startedAt: wallStartedAtRef.current,
            result,
            nationIso: profile.iso,
            opponents: world.nations.filter((n) => n.active).length - 1,
            durationS: Math.round(world.time),
            stats: matchStatsOf(world),
        });
    };
    const quitToMenu = () => {
        if (netClient) {
            // Online there is no save. Closing hands a hosted match to another player.
            void netClient.close();
            setNetClient(null);
            setNetStatus(null);
        } else {
            if (world && !world.over) doSave(AUTOSAVE);
            if (world && !world.over && !reportedRef.current) {
                reportedRef.current = true;
                reportAndRefresh({
                    startedAt: wallStartedAtRef.current,
                    result: "quit",
                    nationIso: profile.iso,
                    opponents: world.nations.filter((n) => n.active).length - 1,
                    durationS: Math.round(world.time),
                    stats: matchStatsOf(world),
                });
            }
        }
        setNetError(null);
        retryLobbyRef.current = null;
        setLobbyId(null);
        setOverlay(null);
        setScreen("menu");
        setWorld(null);
    };

    return {onStart, onLoadSlot, onContinue, doSave, pause, resume, onGameEnd, quitToMenu};
}
