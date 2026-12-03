import {persistKey} from "./LocalDataService.js";

// `load` never throws and fills gaps from `defaults`, or from `normalize(saved, defaults)`.
// `save` silently ignores storage errors and, unless `mirror` is false, copies to disk.
export function createPersistedStore(key, defaults, options = {}) {
    const {normalize, mirror = true} = options;
    const load = () => {
        let saved;
        try {
            saved = JSON.parse(localStorage.getItem(key) || "null");
        } catch {
            saved = null;
        }
        if (normalize) return normalize(saved, defaults);
        if (saved == null || typeof saved !== "object") return {...defaults};
        return {...defaults, ...saved};
    };
    const save = (value) => {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            if (mirror) persistKey(key);
        } catch {
            /* ignore — storage quota / disabled */
        }
    };
    return {load, save};
}
