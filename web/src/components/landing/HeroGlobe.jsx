import {lazy, Suspense, useEffect, useState} from "react";
import {useReducedMotion} from "../../hooks/motion/useReducedMotion.js";
import {canAffordScene} from "../../utils/landing/SceneBudgetUtility.js";
import {whenSceneCanStart} from "../../utils/landing/SceneStartUtility.js";
import {HERO_SHOT} from "../../constants/landing/GlobeShotConstants.js";
import GlobePicture from "./GlobePicture.jsx";
import SceneBoundary from "./SceneBoundary.jsx";

const TILES_BASE = "https://pc9hvrpdxxi66b3t.public.blob.vercel-storage.com";

const GlobeScene = lazy(() => import("./GlobeScene.jsx"));

const ALT =
    "The globe at dusk over North America, with red missiles crossing the Arctic, white missiles going out and interceptors rising from the East Coast";

// The still is the whole picture on phones, on weak machines, without WebGL and with reduced motion. Elsewhere
// the moving scene takes over from the same second once its map has drawn.
export default function HeroGlobe() {
    const reduce = useReducedMotion();
    const [mount, setMount] = useState(false);
    const [live, setLive] = useState(false);

    useEffect(() => {
        if (reduce) return;
        // The game's map reads its tiles from here, so it is set before the scene mounts.
        window.__DB_TILES_BASE__ = TILES_BASE;
        return whenSceneCanStart(() => canAffordScene() && setMount(true));
    }, [reduce]);

    const moving = mount && live && !reduce;
    return (
        <div className="absolute inset-0 isolate">
            <div className={`h-full transition-opacity delay-700 duration-700 ${moving ? "opacity-0" : ""}`}>
                <GlobePicture name="hero" alt={ALT} width={1440} height={900} tall={[540, 750, 860]} first />
            </div>
            {mount && !reduce && (
                <SceneBoundary>
                    <Suspense fallback={null}>
                        <div
                            className={`absolute inset-0 transition-opacity duration-1000 ${moving ? "" : "opacity-0"}`}
                        >
                            <GlobeScene shot={HERO_SHOT} onReady={() => setLive(true)} />
                        </div>
                    </Suspense>
                </SceneBoundary>
            )}
        </div>
    );
}
