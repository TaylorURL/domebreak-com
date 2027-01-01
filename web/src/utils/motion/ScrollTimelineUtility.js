// Some browsers throw from `new ViewTimeline({subject, axis})`, which stops every later scroll animation.
// Without the constructor the animation library measures scroll itself. Call once before the app renders.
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
