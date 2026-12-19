/**
 * Turns off native scroll-driven timelines in browsers whose ViewTimeline constructor rejects the
 * options the animation library passes it.
 *
 * The library builds a timeline with `new ViewTimeline({subject, axis})` whenever a scroll-linked
 * animation covers an element, and it does so inside its animation frame loop. Some browsers throw
 * from that constructor, and because the throw escapes a frame step, the step never finishes and
 * every later animation frame is dropped: the page keeps its scroll position but no scroll-linked
 * animation runs again for the rest of the visit.
 *
 * The library only reaches for a native timeline when `window.ViewTimeline` is defined, and falls
 * back to measuring scroll position itself when it is not, which is the path every browser without
 * scroll-driven timelines already takes. Removing the broken constructor therefore keeps the
 * animations running. A browser whose constructor works keeps the native path.
 */

/**
 * Removes `window.ViewTimeline` when constructing one throws.
 *
 * Call once before the app renders, while nothing has read the constructor yet.
 *
 * @returns {boolean} Whether native scroll-driven timelines are left in place.
 */
export function keepWorkingScrollTimelines() {
    try {
        if (typeof window === "undefined" || typeof document === "undefined") return false;
        if (typeof window.ViewTimeline !== "function") return false;
        const subject = document.createElement("div");
        try {
            new window.ViewTimeline({subject, axis: "y"});
            return true;
        } catch {
            try {
                delete window.ViewTimeline;
            } catch {
                window.ViewTimeline = undefined;
            }
            return typeof window.ViewTimeline === "function";
        }
    } catch {
        return false;
    }
}
