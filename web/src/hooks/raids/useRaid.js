import {useCallback, useEffect, useRef, useState} from "react";
import {RAID, RAID_BATTERIES} from "../../constants/raids/RaidConstants.js";
import {whenPageSettles} from "../../utils/performance/PageSettleUtility.js";

const DEMO_HOLD_MS = 2500;

const LOAD_FAILED = "The raid couldn't load. Check your connection and tap again.";

// What the still picture shows: the demonstration, with every battery down.
const STILL = {
    phase: "planning",
    demo: true,
    selected: null,
    note: null,
    held: true,
    score: {total: RAID.missiles, stopped: 0, hit: 0, unshot: 0, single: 0, fallen: []},
    batteries: RAID_BATTERIES.map(({type}) => ({type})),
    cities: [],
};

// The raid's state for the page, and the actions a visitor has. The scene's code and map load
// after the page settles, or at the first touch if that comes sooner.
export default function useRaid({canvasRef, safeArea, calm}) {
    const [state, setState] = useState(STILL);
    const [ready, setReady] = useState(false);
    const loading = useRef(null);
    const touched = useRef(false);
    const live = useRef(true);

    const load = useCallback(() => {
        loading.current ??= import("../../services/raids/RaidSceneService.js")
            .then(({createRaidScene}) =>
                createRaidScene({canvas: canvasRef.current, safeArea, calm, onChange: setState}),
            )
            .then((scene) => {
                if (!live.current) {
                    scene.destroy();
                    return null;
                }
                if (!touched.current && !calm) scene.startDemo(DEMO_HOLD_MS);
                setReady(true);
                return scene;
            })
            .catch(() => {
                // Without its code the still picture stays up, and the next touch tries again.
                loading.current = null;
                if (touched.current) setState({...STILL, demo: false, note: LOAD_FAILED, batteries: []});
                return null;
            });
        return loading.current;
    }, [canvasRef, safeArea, calm]);

    useEffect(() => {
        live.current = true;
        const cancel = whenPageSettles(load);
        return () => {
            live.current = false;
            cancel();
            loading.current?.then((scene) => scene?.destroy());
            loading.current = null;
        };
    }, [load]);

    const act = useCallback(
        (run) => {
            touched.current = true;
            load().then((scene) => scene && run(scene));
        },
        [load],
    );
    // Hovering is not a decision to play, so it never loads anything.
    const peek = useCallback((run) => {
        if (touched.current || loading.current) loading.current?.then((scene) => scene && run(scene));
    }, []);

    return {state, ready, act, peek};
}
