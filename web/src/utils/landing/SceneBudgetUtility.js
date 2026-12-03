import {drawsInSoftware} from "../graphics/SoftwareRendererUtility.js";

// The hero scene costs a few megabytes and WebGL, so weak devices skip it. A value the
// browser doesn't report counts as a pass.

// At least 4 GB of memory and 4 cores. deviceMemory comes in powers of two, up to 8.
const MIN_MEMORY_GB = 4;
const MIN_CORES = 4;

// On narrow screens the text covers most of the scene, so it isn't worth loading.
const MIN_WIDTH_PX = 1024;

// Anything the Network Information API calls slower than 4g is a connection
// that would spend the whole visit fetching tiles.
const FAST_CONNECTION = "4g";

/**
 * Whether the hero's animated scene is worth mounting on this machine.
 *
 * @returns {boolean}
 */
export function canAffordScene() {
    if (typeof window === "undefined" || typeof navigator === "undefined") return false;
    if (window.innerWidth < MIN_WIDTH_PX) return false;

    const memory = navigator.deviceMemory;
    if (typeof memory === "number" && memory < MIN_MEMORY_GB) return false;

    const cores = navigator.hardwareConcurrency;
    if (typeof cores === "number" && cores < MIN_CORES) return false;

    // saveData is the visitor saying so themselves, which outranks everything
    // else here.
    const connection = navigator.connection;
    if (connection?.saveData) return false;
    if (connection?.effectiveType && connection.effectiveType !== FAST_CONNECTION) return false;

    return !drawsInSoftware();
}
