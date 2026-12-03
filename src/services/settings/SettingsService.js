// Missing settings fall back to DEFAULT_SETTINGS, so loadSettings always returns them all.
import {createPersistedStore} from "../storage/PersistedStoreService.js";
import {DEFAULT_KEYS} from "../../utils/keybindings/KeybindingUtility.js";

const DEFAULT_SETTINGS = {
    speed: 1,
    globe: true,
    reduceMotion: false,
    opponents: 5,
    musicVol: 0.5,
    sfxVol: 0.8,
    keys: DEFAULT_KEYS,
};

// `keys` is merged per action, so an action missing from a save keeps its default key.
const store = createPersistedStore("domebreak.settings", DEFAULT_SETTINGS, {
    normalize: (saved, defaults) => ({
        ...defaults,
        ...(saved || {}),
        keys: {...DEFAULT_KEYS, ...(saved?.keys || {})},
    }),
});

export const loadSettings = store.load;
export const saveSettings = store.save;
