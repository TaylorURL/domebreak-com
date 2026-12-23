// An explosion on the map, drawn on its own canvas by BlastService.js. `side` is who fired: "own", "ally" or
// "hostile". It colors the fire; interceptions and misses are always pale blue. `warhead` gives a landing its
// size and shape, and `angle` is the missile's course on screen in radians.
import {useEffect, useRef} from "react";
import {blastSpec} from "../../constants/maps/BlastConstants.js";
import {playBlast} from "../../services/maps/BlastService.js";

export default function Explosion({kind = "hit", side = "hostile", warhead, angle}) {
    const canvasRef = useRef(null);
    const {size} = blastSpec(kind, warhead);
    useEffect(() => playBlast(canvasRef.current, {kind, side, warhead, angle}), [kind, side, warhead, angle]);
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
