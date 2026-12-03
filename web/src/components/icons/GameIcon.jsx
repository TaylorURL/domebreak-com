// Draws a game icon as a CSS mask in the text color, so one icon file works in any color.
// `name` is a slug like "dome" or "radar".
export default function GameIcon({name, size = 20, className, style}) {
    return (
        <span
            aria-hidden
            className={className}
            style={{
                display: "inline-block",
                width: size,
                height: size,
                backgroundColor: "currentColor",
                WebkitMaskImage: `url(/icons/${name}.svg)`,
                maskImage: `url(/icons/${name}.svg)`,
                WebkitMaskRepeat: "no-repeat",
                maskRepeat: "no-repeat",
                WebkitMaskPosition: "center",
                maskPosition: "center",
                WebkitMaskSize: "contain",
                maskSize: "contain",
                ...style,
            }}
        />
    );
}
