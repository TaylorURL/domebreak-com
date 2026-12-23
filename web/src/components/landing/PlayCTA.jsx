import {cn} from "../../utils/styles/ClassNameUtility.js";
import {button} from "../../constants/styles/VariantConstants.js";

// The main "Play Free" action, always to the download page. One component keeps every one the same.
export default function PlayCTA({className, size = "lg", onClick}) {
    return (
        <a href="#/download" onClick={onClick} className={cn(button({variant: "primary", size}), className)}>
            Play Free
        </a>
    );
}
