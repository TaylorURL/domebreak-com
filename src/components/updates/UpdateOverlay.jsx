import {useCallback, useEffect, useState} from "react";
import {menuButton} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";

// Shown when a new version is out or a match host turned this client away. Normally it can be closed; when
// `forced`, it starts the update itself and can only be closed if that update fails.

// The website uses hash routes, so the download page is /#/download.
const DOWNLOAD_URL = "https://domebreak.com/#/download";

// ipcRenderer.invoke rejections arrive wrapped ("Error invoking remote method
// 'update:start': Error: <reason>") — surface just the reason.
function updateErrorMessage(e) {
    return String(e?.message || e)
        .split("Error invoking remote method 'update:start': ")
        .pop()
        .replace(/^Error:\s*/, "");
}

const BUSY_LABEL = {
    downloading: (percent) => `Downloading… ${Math.round(percent * 100)}%`,
    installing: () => "Installing…",
    restarting: () => "Restarting…",
};

export default function UpdateOverlay({currentVersion, latestVersion, forced = false, onDismiss}) {
    const inDesktopApp = typeof window !== "undefined" && !!window.dbLocal;
    const updater = typeof window !== "undefined" ? window.dbUpdater : undefined;
    const canSelfUpdate = inDesktopApp && !!updater;
    const [phase, setPhase] = useState("idle");
    const [percent, setPercent] = useState(0);
    const [error, setError] = useState(null);
    useEffect(() => {
        if (!updater) return undefined;
        return updater.onProgress((info) => {
            if (info?.phase) setPhase(info.phase);
            if (typeof info?.percent === "number") setPercent(info.percent);
        });
    }, [updater]);
    const busy = phase !== "idle" && phase !== "error";
    const startUpdate = useCallback(async () => {
        setError(null);
        setPercent(0);
        setPhase("downloading");
        try {
            await updater.start(latestVersion || null);
        } catch (e) {
            setPhase("error");
            setError(updateErrorMessage(e));
        }
    }, [updater, latestVersion]);
    // A forced update starts as soon as this opens. Without an updater, the "Get the Update" link
    // below is shown instead.
    useEffect(() => {
        if (forced && canSelfUpdate && phase === "idle") void startUpdate();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [forced, canSelfUpdate]);
    // A forced update can be closed only after it fails, so a broken install never locks the player out.
    const canDismiss = forced ? phase === "error" || !canSelfUpdate : !busy;
    return (
        <div
            className="fixed inset-0 z-50 grid place-items-center p-6 bg-[rgba(0,0,0,0.76)] backdrop-blur-[6px] pointer-events-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="db-update-title"
        >
            <div className="relative w-[min(520px,94vw)] grid gap-3 px-7 py-[24px] border border-line bg-panel-2 text-text motion-safe:animate-[dbPop_220ms_var(--ease-out)]">
                <div id="db-update-title" className="text-[20px] font-semibold tracking-[-0.01em] text-center">
                    {forced ? "Update Required" : "Update Available"}
                </div>
                <p className="text-center text-[13px] text-dim m-0">
                    {latestVersion ? `DomeBreak v${latestVersion} is out` : "A newer DomeBreak is out"}
                    {currentVersion ? `. You are on v${currentVersion}.` : "."}{" "}
                    {forced
                        ? "Installing the latest version before you play."
                        : "Multiplayer requires the latest version; single player is unaffected."}
                </p>
                {phase === "error" && (
                    <p className="text-center text-[12px] text-danger m-0" role="alert">
                        Automatic update failed: {error}
                    </p>
                )}
                {busy && (
                    <div
                        className="h-1 overflow-hidden bg-line"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={phase === "downloading" ? Math.round(percent * 100) : undefined}
                    >
                        <div
                            className="h-full bg-accent transition-[width] duration-150 motion-reduce:transition-none"
                            style={{width: `${phase === "downloading" ? Math.round(percent * 100) : 100}%`}}
                        />
                    </div>
                )}
                <div className="flex gap-2 justify-center flex-wrap mt-2">
                    {canSelfUpdate ? (
                        <button className={cn(menuButton({variant: "primary"}))} disabled={busy} onClick={startUpdate}>
                            {busy ? BUSY_LABEL[phase](percent) : phase === "error" ? "Try Again" : "Update Now"}
                        </button>
                    ) : inDesktopApp ? (
                        <a
                            className={cn(menuButton({variant: "primary"}), "text-center no-underline")}
                            href={DOWNLOAD_URL}
                            target="_blank"
                            rel="noreferrer"
                        >
                            Get the Update
                        </a>
                    ) : (
                        <button
                            className={cn(menuButton({variant: "primary"}))}
                            onClick={() => window.location.reload()}
                        >
                            Reload to Update
                        </button>
                    )}
                    {canDismiss && (
                        <button className={menuButton()} onClick={onDismiss}>
                            {forced ? "Play Offline" : "Not Now"}
                        </button>
                    )}
                </div>
                {canSelfUpdate && !busy && (
                    <a
                        className="text-center text-[12px] text-dim underline underline-offset-2 hover:text-text"
                        href={DOWNLOAD_URL}
                        target="_blank"
                        rel="noreferrer"
                    >
                        Or download the update manually
                    </a>
                )}
            </div>
        </div>
    );
}
