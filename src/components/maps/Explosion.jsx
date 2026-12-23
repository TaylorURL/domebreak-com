// An explosion on the map, drawn on its own canvas by BlastService.js. `side` is who fired: "own", "ally" or
// "hostile". It colors the fire; interceptions and misses are always pale blue.
import {useEffect, useRef} from "react";
import {BLASTS} from "../../constants/maps/BlastConstants.js";
import {playBlast} from "../../services/maps/BlastService.js";

export default function Explosion({kind = "hit", side = "hostile"}) {
    const canvasRef = useRef(null);
    const {size} = BLASTS[kind] || BLASTS.hit;
    useEffect(() => playBlast(canvasRef.current, kind, side), [kind, side]);
    // No box of its own, so it centers on the marker's point and never catches a click.
    return (
        <div style={{position: "relative", width: 0, height: 0, pointerEvents: "none"}}>
            <canvas
                ref={canvasRef}
                style={{position: "absolute", left: -size / 2, top: -size / 2, width: size, height: size}}
            />
        </div>
    );
}
