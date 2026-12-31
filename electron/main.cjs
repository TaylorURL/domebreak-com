const {app, BrowserWindow, shell, ipcMain} = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");
const {registerUpdater} = require("./services/updates/UpdaterService.cjs");

// Set before ready so a dev run's menu bar and About panel say "DomeBreak", not "Electron";
// the packaged bundle gets the name from productName.
app.setName("DomeBreak");

const DIST = path.join(__dirname, "..", "dist");
// Window and taskbar icon on Windows and Linux. On macOS the packaged Dock uses the .icns made
// from build/icon.png, so this only replaces the generic Electron icon in dev.
const ICON = path.join(__dirname, "icon.png");

// Machine-local data folder: auth session + mirrored saves/settings live here
// as one JSON file per key (key is URI-encoded to stay filename-safe).
const DATA_DIR = path.join(app.getPath("userData"), "GameData");
const keyFile = (key) => path.join(DATA_DIR, encodeURIComponent(key) + ".json");

function registerLocalStore() {
    // Owner-only: the folder holds the auth session token alongside saves.
    fs.mkdirSync(DATA_DIR, {recursive: true, mode: 0o700});
    ipcMain.handle("db:list", () => {
        const out = {};
        for (const f of fs.readdirSync(DATA_DIR)) {
            if (!f.endsWith(".json")) continue;
            try {
                out[decodeURIComponent(f.slice(0, -5))] = fs.readFileSync(path.join(DATA_DIR, f), "utf8");
            } catch {
                /* unreadable entry — skip */
            }
        }
        return out;
    });
    ipcMain.handle("db:set", (_e, key, value) => {
        fs.writeFileSync(keyFile(key), String(value), {mode: 0o600});
    });
    ipcMain.handle("db:del", (_e, key) => {
        fs.rmSync(keyFile(key), {force: true});
    });
    ipcMain.handle("db:dir", () => DATA_DIR);
}

// True only for http/https. Anything unparseable counts as unsafe.
function isWebUrl(url) {
    try {
        const {protocol} = new URL(url);
        return protocol === "http:" || protocol === "https:";
    } catch {
        return false;
    }
}

const MIME = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".pmtiles": "application/octet-stream",
    ".geojson": "application/json",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
};

function startServer() {
    return new Promise((resolve) => {
        const server = http.createServer((req, res) => {
            let urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
            if (urlPath === "/") urlPath = "/index.html";
            let filePath = path.normalize(path.join(DIST, urlPath));
            // Compare against DIST + separator: a bare startsWith would also
            // accept a sibling directory whose name merely begins with "dist".
            if (filePath !== DIST && !filePath.startsWith(DIST + path.sep)) {
                res.writeHead(403);
                return res.end();
            }
            fs.stat(filePath, (err, stat) => {
                if (err || !stat.isFile()) {
                    filePath = path.join(DIST, "index.html");
                }
                fs.stat(filePath, (e2, s2) => {
                    if (e2) {
                        res.writeHead(404);
                        return res.end();
                    }
                    const ext = path.extname(filePath).toLowerCase();
                    const type = MIME[ext] || "application/octet-stream";
                    const range = req.headers.range;
                    if (range) {
                        const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
                        let start = m[1] ? parseInt(m[1], 10) : 0;
                        let end = m[2] ? parseInt(m[2], 10) : s2.size - 1;
                        if (isNaN(start)) start = 0;
                        if (isNaN(end) || end >= s2.size) end = s2.size - 1;
                        res.writeHead(206, {
                            "Content-Type": type,
                            "Accept-Ranges": "bytes",
                            "Content-Range": `bytes ${start}-${end}/${s2.size}`,
                            "Content-Length": end - start + 1,
                        });
                        fs.createReadStream(filePath, {start, end}).pipe(res);
                    } else {
                        res.writeHead(200, {"Content-Type": type, "Content-Length": s2.size, "Accept-Ranges": "bytes"});
                        fs.createReadStream(filePath).pipe(res);
                    }
                });
            });
        });
        server.listen(0, "127.0.0.1", () => resolve(server.address().port));
    });
}

async function createWindow() {
    const port = await startServer();
    const win = new BrowserWindow({
        width: 1440,
        height: 920,
        minWidth: 1024,
        minHeight: 680,
        icon: ICON,
        backgroundColor: "#000000",
        title: "DomeBreak",
        // The page draws its own title bar and leaves these controls a gutter sized to them:
        // a change to their position or size here must move that gutter in StatusStrip.jsx too.
        titleBarStyle: "hidden",
        trafficLightPosition: {x: 14, y: 18},
        titleBarOverlay: {color: "#000000", symbolColor: "#a3a3a3", height: 34},
        webPreferences: {
            contextIsolation: true,
            preload: path.join(__dirname, "Preload.cjs"),
            devTools: false,
            spellcheck: false,
            backgroundThrottling: false,
        },
    });
    win.setMenuBarVisibility(false);
    // Full screen hides the window controls, so the page is told when the
    // window enters or leaves it and the strip can close up its gutter.
    const sendFullScreen = () => win.webContents.send("shell:fullscreen", win.isFullScreen());
    win.on("enter-full-screen", sendFullScreen);
    win.on("leave-full-screen", sendFullScreen);
    // Nothing may reveal a web runtime: no browser context menu, zoom, reload or devtools keys.
    // Game keys pass through.
    win.webContents.on("context-menu", (e) => e.preventDefault());
    win.webContents.setVisualZoomLevelLimits(1, 1);
    win.webContents.on("before-input-event", (e, input) => {
        const mod = input.control || input.meta;
        const k = (input.key || "").toLowerCase();
        const blocked =
            (mod && ["r", "=", "-", "+", "0"].includes(k)) ||
            k === "f5" ||
            k === "f12" ||
            (mod && input.shift && k === "i") ||
            (input.meta && input.alt && k === "i");
        if (blocked) e.preventDefault();
    });
    // Only http(s) reaches the OS: openExternal with any other scheme (file:, smb:, app schemes)
    // would let a link run local protocol handlers outside the sandbox.
    win.webContents.setWindowOpenHandler(({url}) => {
        if (isWebUrl(url)) shell.openExternal(url);
        return {action: "deny"};
    });
    // The window never leaves the bundled app: a remote page in the main frame would get the
    // preload bridge and its local-store IPC.
    const appOrigin = `http://127.0.0.1:${port}`;
    win.webContents.on("will-navigate", (e, url) => {
        if (url !== appOrigin && !url.startsWith(`${appOrigin}/`)) e.preventDefault();
    });
    win.loadURL(`${appOrigin}/`);
}

// A second copy would share GameData and overwrite this one's saves, so it hands over and quits.
if (!app.requestSingleInstanceLock()) app.exit();
app.on("second-instance", () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win?.isMinimized()) win.restore();
    win?.focus();
});

app.whenReady().then(() => {
    // A dev run is the generic Electron binary, so set the game's Dock icon; the packaged .app
    // carries its own .icns.
    if (process.platform === "darwin" && !app.isPackaged && app.dock) {
        try {
            app.dock.setIcon(ICON);
        } catch {
            /* non-fatal — dock icon is cosmetic */
        }
    }
    registerLocalStore();
    registerUpdater();
    ipcMain.handle("shell:fullscreen", (e) => BrowserWindow.fromWebContents(e.sender)?.isFullScreen() ?? false);
    createWindow();
});
app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
});
