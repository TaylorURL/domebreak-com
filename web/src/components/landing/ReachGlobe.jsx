import {useEffect, useRef, useState} from "react";
import {useReducedMotion} from "motion/react";
import {cn} from "../../utils/styles/ClassNameUtility.js";

// Loads its map only when the section comes near the screen.
export default function ReachGlobe({reach, className}) {
    const canvasRef = useRef(null);
    const globeRef = useRef(null);
    const calm = useReducedMotion();
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let live = true;
        const io = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting) return;
                io.disconnect();
                import("../../services/globe/ReachGlobeService.js")
                    .then(({createReachGlobe}) => {
                        if (!live) return;
                        globeRef.current = createReachGlobe({canvas: canvasRef.current, calm: !!calm});
                        setReady(true);
                    })
                    .catch(() => {});
            },
            {rootMargin: "300px 0px"},
        );
        io.observe(canvasRef.current);
        return () => {
            live = false;
            io.disconnect();
            globeRef.current?.destroy();
            globeRef.current = null;
            setReady(false);
        };
    }, [calm]);

    useEffect(() => {
        if (ready) globeRef.current?.show(reach);
    }, [ready, reach]);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden
            className={cn(
                "block w-full transition-opacity duration-500",
                ready ? "opacity-100" : "opacity-0",
                className,
            )}
        />
    );
}
