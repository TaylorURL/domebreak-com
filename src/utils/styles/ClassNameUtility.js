import {clsx} from "clsx";
import {twMerge} from "tailwind-merge";

/**
 * Merge class names; when Tailwind classes conflict, the later one wins. Pass whole class
 * strings, since Tailwind can't find classes built from pieces at runtime.
 *
 * @param {...(string|false|null|undefined|Record<string, boolean>)} inputs
 * @returns {string}
 */
export function cn(...inputs) {
    return twMerge(clsx(inputs));
}
