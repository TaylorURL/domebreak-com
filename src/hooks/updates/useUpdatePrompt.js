// When the player is asked to update, and when the desktop app makes them.
import {useEffect, useRef, useState} from "react";
import useUpdateCheck from "./useUpdateCheck.js";

export function useUpdatePrompt(screen) {
    // An outdated build is asked to update once, and again on each multiplayer attempt, which the host
    // refuses. Single player is never blocked.
    const {updateAvailable, latestVersion, currentVersion} = useUpdateCheck();
    const [updatePrompt, setUpdatePrompt] = useState(false);
    // The version the host asked for when it turned this client away; used when version.json
    // couldn't be fetched.
    const [requiredVersion, setRequiredVersion] = useState(null);
    // Only the desktop app can install updates itself, so only there is an update required.
    const canSelfUpdate = typeof window !== "undefined" && !!window.dbUpdater;
    // Set when the player closes a required update after it failed, so a broken updater doesn't trap them
    // at the menu for the rest of the session.
    const [updateBailed, setUpdateBailed] = useState(false);
    const updatePromptedRef = useRef(false);
    // The browser can't update itself, so it is told once about a new version. The desktop app uses the
    // required update below instead.
    useEffect(() => {
        if (!updateAvailable || canSelfUpdate || updatePromptedRef.current) return;
        updatePromptedRef.current = true;
        setUpdatePrompt(true);
    }, [updateAvailable, canSelfUpdate]);
    // The desktop app must update as soon as the player is at the menu. It waits during a game so no match
    // is cut off.
    const forceUpdate = updateAvailable && canSelfUpdate && screen === "menu" && !updateBailed;
    // Back out of the update overlay. In the forced case this is only wired up
    // after a failed self-update, and latching updateBailed stops the re-force.
    const dismissUpdate = () => {
        setUpdatePrompt(false);
        setUpdateBailed(true);
    };
    // The menu's update button: clears updateBailed so the desktop app tries the install again, and shows the
    // prompt for the browser.
    const openUpdate = () => {
        setUpdateBailed(false);
        setUpdatePrompt(true);
    };

    return {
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
    };
}
