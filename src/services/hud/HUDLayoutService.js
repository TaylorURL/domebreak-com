// Where the player moved, resized or hid each HUD panel. Saved on this computer like
// settings (see persistKey in LocalDataService.js), not to the account.
import {createPersistedStore} from "../storage/PersistedStoreService.js";
import {clamp} from "../../utils/math/MathUtility.js";

// Listed in menu order. The dock and its drawer can't be moved, since the drawer is the
// only way into most command screens.
export const HUD_PANELS = [
    {id: "strip", label: "Status Strip"},
    {id: "tracker", label: "Objective Tracker"},
    {id: "deck", label: "Command Deck"},
    {id: "log", label: "Event Log"},
    {id: "layers", label: "Globe and Layers"},
    // Match chat is saved for everyone, but the layout menu lists it only in
    // multiplayer (see HUDLayoutMenu's `panels` prop).
    {id: "comms", label: "Comms", online: true},
];

// Tight on purpose, so a panel can't become unreadable, cover the map or vanish.
export const HUD_SCALE_MIN = 0.7;
export const HUD_SCALE_MAX = 1.4;
export const HUD_OPACITY_MIN = 0.35;
export const HUD_OPACITY_MAX = 1;

// A panel at rest: full size, fully opaque, visible, and sitting where the HUD
// docks it. dx/dy are pixel offsets from that default docked position.
const PANEL_DEFAULT = {dx: 0, dy: 0, scale: 1, opacity: 1, hidden: false};

export const DEFAULT_HUD_LAYOUT = Object.fromEntries(HUD_PANELS.map((p) => [p.id, {...PANEL_DEFAULT}]));

// Missing or bad fields fall back to the default, so a partial save still gives
// a full, valid panel.
export function normalizePanel(p) {
    const s = {...PANEL_DEFAULT, ...(p || {})};
    return {
        dx: Number.isFinite(s.dx) ? s.dx : 0,
        dy: Number.isFinite(s.dy) ? s.dy : 0,
        scale: clamp(Number.isFinite(s.scale) ? s.scale : 1, HUD_SCALE_MIN, HUD_SCALE_MAX),
        opacity: clamp(Number.isFinite(s.opacity) ? s.opacity : 1, HUD_OPACITY_MIN, HUD_OPACITY_MAX),
        hidden: !!s.hidden,
    };
}

// The key carries a version: offsets are measured from where a panel docks, so a layout saved against other
// docking spots must not be read back. Every known panel is always present and in-bounds after load. Corrupt or
// missing blobs fall back to defaults automatically.
const store = createPersistedStore("domebreak.hudLayout.v2", DEFAULT_HUD_LAYOUT, {
    normalize: (saved) => {
        const out = {};
        for (const p of HUD_PANELS) out[p.id] = normalizePanel(saved?.[p.id]);
        return out;
    },
});

export const loadHudLayout = store.load;
export const saveHudLayout = store.save;
