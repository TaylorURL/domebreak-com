#!/usr/bin/env node
// Renames the dev Electron.app in node_modules to "DomeBreak": macOS takes the menu-bar name from its
// Info.plist, which app.setName() cannot override (electron/electron#18463). Runs on postinstall.
const {execFileSync} = require("node:child_process");
const {existsSync} = require("node:fs");
const path = require("node:path");

const NAME = "DomeBreak";

if (process.platform !== "darwin") process.exit(0);

const app = path.join(__dirname, "..", "node_modules", "electron", "dist", "Electron.app");
const plist = path.join(app, "Contents", "Info.plist");
if (!existsSync(plist)) process.exit(0);

// Only the display names change: CFBundleExecutable must stay "Electron", the binary's real name.
const set = (key) => {
    try {
        execFileSync("/usr/libexec/PlistBuddy", ["-c", `Set :${key} ${NAME}`, plist]);
    } catch {
        try {
            execFileSync("/usr/libexec/PlistBuddy", ["-c", `Add :${key} string ${NAME}`, plist]);
        } catch {
            /* PlistBuddy missing or key unwritable — leave it, non-fatal */
        }
    }
};

set("CFBundleName");
set("CFBundleDisplayName");

// Bump the bundle mtime so LaunchServices re-reads the plist on next launch
// instead of serving a cached "Electron" name.
try {
    execFileSync("touch", [app]);
} catch {
    /* non-fatal */
}

// The Dock and Cmd-Tab read the name from the LaunchServices cache, which ignores the mtime bump, so
// the bundle is registered again.
const LSREGISTER =
    "/System/Library/Frameworks/CoreServices.framework" +
    "/Versions/A/Frameworks/LaunchServices.framework/Versions/A/Support/lsregister";
if (existsSync(LSREGISTER)) {
    try {
        execFileSync(LSREGISTER, ["-f", app]);
    } catch {
        /* non-fatal — Dock name will refresh after a cache rebuild */
    }
}
