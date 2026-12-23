import {cn} from "../../utils/styles/ClassNameUtility.js";
import {useInViewOnce} from "../../hooks/motion/useInViewOnce.js";

// Upright windows get the tall crop, which is framed for them rather than cut from the wide one.
const UPRIGHT = "(max-aspect-ratio: 1/1)";

const SIZES = {
    wide: [1440, 2400],
    tall: [860],
};

// A browser's own lazy loading fetches pictures two or three screens ahead, in the first screen's way.
const NEAR = {rootMargin: "700px 0px"};

const srcSet = (name, shape, widths) => widths.map((w) => `/shots/globe-${name}-${shape}-${w}w.webp ${w}w`).join(", ");

// One still of the globe, in both crops. `first` marks the picture the page opens on.
export default function GlobePicture({name, alt, width, height, first = false, tall = SIZES.tall, className}) {
    const [ref, near] = useInViewOnce(NEAR);
    const load = first || (near && typeof window !== "undefined");
    return (
        <picture>
            {load && <source media={UPRIGHT} srcSet={srcSet(name, "tall", tall)} sizes="100vw" />}
            <img
                ref={ref}
                src={load ? `/shots/globe-${name}-wide-1440w.webp` : undefined}
                srcSet={load ? srcSet(name, "wide", SIZES.wide) : undefined}
                sizes="100vw"
                width={width}
                height={height}
                alt={alt}
                fetchPriority={first ? "high" : undefined}
                decoding="async"
                className={cn("h-full w-full object-cover", className)}
            />
        </picture>
    );
}
