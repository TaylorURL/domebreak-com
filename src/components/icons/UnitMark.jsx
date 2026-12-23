import {useEffect, useReducer} from "react";
import {unitMark} from "../../services/icons/UnitMarkService.js";

// A unit's plate and icon as one image. `side` is "own", "ally", "hostile", "peace" or "command".
export default function UnitMark({type, side = "own", size = 28}) {
    const [, redraw] = useReducer((n) => n + 1, 0);
    const image = unitMark(type, side);
    useEffect(() => {
        if (!image) unitMark(type, side, redraw);
    }, [image, type, side]);
    return (
        <span
            aria-hidden="true"
            style={{
                display: "block",
                width: size,
                height: size,
                backgroundImage: image || undefined,
                backgroundSize: "100% 100%",
            }}
        />
    );
}
