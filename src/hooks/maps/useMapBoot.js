// Loading veil + first-frame camera framing for the live match.
import {useEffect} from "react";
import {START_CAM} from "../../constants/games/GameConstants.js";
import {unwrapLng} from "../../utils/geo/GeoUtility.js";
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

export function useMapBoot({w, mySlot, mapRef, setMapReady, setBooting}) {
    // Backup timer that lifts the loading screen even if the map never loads, so a WebGL error can't leave
    // the screen black. handleMap lifts it sooner when the map settles.
    useEffect(() => {
        const t = setTimeout(() => setBooting(false), START_CAM.bootMs);
        return () => clearTimeout(t);
    }, [setBooting]);

    // Start the camera on the player's capital, zoomed to fit their cities. Padding keeps a small
    // nation from filling the screen.
    const frameOnCapital = (m) => {
        const mine = w.cities.filter((c) => c.slot === mySlot && c.alive);
        if (!mine.length) return;
        const cap = mine.find((c) => c.cap) || mine[0];
        // Farthest city from the capital, with longitude wrapped so a nation split by the 180th meridian
        // still frames right.
        let dLat = 0.05,
            dLng = 0.05;
        for (const c of mine) {
            const dl = unwrapLng(c.lng - cap.lng, 0);
            dLat = Math.max(dLat, Math.abs(c.lat - cap.lat));
            dLng = Math.max(dLng, Math.abs(dl));
        }
        dLat *= START_CAM.spanPad;
        dLng *= START_CAM.spanPad;
        safeMap(m, (mm) =>
            mm.fitBounds(
                [
                    [cap.lng - dLng, cap.lat - dLat],
                    [cap.lng + dLng, cap.lat + dLat],
                ],
                {
                    padding: Math.min(START_CAM.padPx, m.getContainer().clientHeight * 0.05),
                    maxZoom: START_CAM.maxZoom,
                    duration: 0,
                },
            ),
        );
    };

    // Map is live: frame home, then hold the loading veil until the tiles settle
    // (map "idle"), with a hard failsafe so a slow/never-idling map still reveals.
    const handleMap = (m) => {
        mapRef.current = m;
        setMapReady((x) => x + 1);
        // MapLibre can start at 400x300 if the page layout isn't ready yet, leaving a tiny globe. Resize now,
        // next frame and a bit later to catch late layout.
        const fit = () => safeMap(m, (mm) => mm.resize());
        fit();
        requestAnimationFrame(fit);
        setTimeout(fit, 200);
        frameOnCapital(m);
        let settled = false;
        const reveal = () => {
            if (settled) return;
            settled = true;
            setBooting(false);
        };
        try {
            m.once("idle", reveal);
        } catch {
            reveal();
        }
        // (the mount-scoped failsafe above also lifts the veil after bootMs)
    };

    return handleMap;
}
