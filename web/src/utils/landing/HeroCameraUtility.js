import {frameBox} from "./HeroFrameUtility.js";

// Padding that centers the camera in the frame from HeroFrameUtility.js. On narrow screens
// the text covers most of the map, so it just shifts a little right.
export function framePad(m) {
    let w = 0;
    let h = 0;
    try {
        const c = m.getContainer();
        w = c.clientWidth || 0;
        h = c.clientHeight || 0;
    } catch {
        /* tearing down */
    }
    if (w < 1024) return {top: 0, right: 0, bottom: 0, left: w >= 640 ? w * 0.1 : 0};
    const box = frameBox(w, h);
    const x = (box.left + box.right) / 2;
    const y = (box.top + box.bottom) / 2;
    return {
        top: Math.max(0, 2 * y - h),
        right: Math.max(0, w - 2 * x),
        bottom: Math.max(0, h - 2 * y),
        left: Math.max(0, 2 * x - w),
    };
}
