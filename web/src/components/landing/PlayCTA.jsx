import {Play} from "lucide-react";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {scrollToId} from "../../utils/navigation/NavigationUtility.js";
import {button} from "../../constants/styles/VariantConstants.js";

// The main "Play Free" button, linking to the download page. One component keeps every
// one of these the same.
export default function PlayCTA({className, size = "lg", onClick}) {
    return (
        <button
            type="button"
            onClick={onClick ?? (() => scrollToId("download"))}
            aria-label="Play DomeBreak free: go to the download page"
            className={cn(button({variant: "primary", size}), className)}
        >
            <Play size={size === "lg" ? 16 : 14} fill="currentColor" />
            <span>Play Free</span>
        </button>
    );
}

// Compact "Play Free" control for the nav bar — same destination, the same
// primary surface at the size the header cluster is built on.
export function PlayNavLink({className}) {
    return (
        <button
            type="button"
            onClick={() => scrollToId("download")}
            aria-label="Play DomeBreak free: go to the download page"
            className={cn(button({variant: "primary", size: "sm"}), className)}
        >
            <Play size={13} fill="currentColor" />
            <span>Play Free</span>
        </button>
    );
}
