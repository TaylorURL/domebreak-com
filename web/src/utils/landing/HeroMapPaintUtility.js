import {
    NEUTRAL_LINE,
    NEUTRAL_TINT,
    TINT_OPACITY,
    US_LINE,
    US_TINT,
    US_TINT_OPACITY,
} from "../../constants/landing/HeroSceneConstants.js";

// Each nation gets a grey from its flag color; the US gets a stronger tint and white
// border. `cols` may be null before colors.json loads.
export const paintMap = (m, cols) => {
    try {
        const tint = [];
        const line = [];
        if (cols) {
            // Rec. 709 luminance, held inside a narrow band so a dark flag
            // and a bright one both read as a wash rather than as ink.
            const grey = (c, lo, hi) => {
                const l = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
                const v = Math.round(lo + l * (hi - lo));
                return `rgb(${v},${v},${v})`;
            };
            for (const [gid, c] of Object.entries(cols)) {
                tint.push(gid, gid === "USA" ? US_TINT : grey(c, 56, 132));
                line.push(gid, gid === "USA" ? US_LINE : grey(c, 38, 86));
            }
        } else {
            tint.push("USA", US_TINT);
            line.push("USA", US_LINE);
        }
        m.setPaintProperty("country-tint", "fill-color", ["match", ["get", "GID_0"], ...tint, NEUTRAL_TINT]);
        m.setPaintProperty("country-tint", "fill-opacity", [
            "match",
            ["get", "GID_0"],
            "USA",
            US_TINT_OPACITY,
            TINT_OPACITY,
        ]);
        m.setPaintProperty("country-line", "line-color", ["match", ["get", "GID_0"], ...line, NEUTRAL_LINE]);
        m.setPaintProperty("country-line", "line-width", ["match", ["get", "GID_0"], "USA", 1.8, 0.6]);
        m.setPaintProperty("country-line", "line-opacity", ["match", ["get", "GID_0"], "USA", 0.95, 0.5]);
        // Terrain shows more at the hero's fixed close zoom than the game's zoom ramp allows.
        m.setPaintProperty("relief", "raster-opacity", [
            "interpolate",
            ["linear"],
            ["zoom"],
            3.2,
            0,
            3.8,
            0.35,
            5.5,
            0.92,
        ]);
    } catch {
        /* style not ready — retried on next styledata */
    }
};
