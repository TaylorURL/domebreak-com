import {cn} from "../../utils/styles/ClassNameUtility.js";

// Upright windows get the tall crop, which is framed for them rather than cut from the wide one.
const UPRIGHT = "(max-aspect-ratio: 1/1)";

const SIZES = {
    wide: [1440, 2400],
    tall: [860],
};

const srcSet = (name, shape, widths) => widths.map((w) => `/shots/globe-${name}-${shape}-${w}w.webp ${w}w`).join(", ");

// One still of the globe, in both crops. `first` marks the picture the page opens on.
export default function GlobePicture({name, alt, width, height, first = false, tall = SIZES.tall, className}) {
    return (
        <picture>
            <source media={UPRIGHT} srcSet={srcSet(name, "tall", tall)} sizes="100vw" />
            <img
                src={`/shots/globe-${name}-wide-1440w.webp`}
                srcSet={srcSet(name, "wide", SIZES.wide)}
                sizes="100vw"
                width={width}
                height={height}
                alt={alt}
                loading={first ? "eager" : "lazy"}
                fetchPriority={first ? "high" : undefined}
                decoding="async"
                className={cn("h-full w-full object-cover", className)}
            />
        </picture>
    );
}
