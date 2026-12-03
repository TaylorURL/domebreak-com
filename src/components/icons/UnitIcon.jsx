import {cn} from "../../utils/styles/ClassNameUtility.js";

// Draws an icon from /public/icons as a CSS mask so it can take any color. The icons are CC BY 3.0
// (Lorc, Delapouite) from game-icons.net; the credit is in LICENSE.md.
export default function UnitIcon({name, color = "currentColor", size = 18, className = ""}) {
    const url = `/icons/${name}.svg`;
    return (
        <span
            className={cn(
                "inline-block flex-none [mask-size:contain] [mask-repeat:no-repeat] [mask-position:center] align-middle",
                className,
            )}
            aria-hidden="true"
            style={{
                width: size,
                height: size,
                background: color,
                WebkitMaskImage: `url(${url})`,
                maskImage: `url(${url})`,
            }}
        />
    );
}
