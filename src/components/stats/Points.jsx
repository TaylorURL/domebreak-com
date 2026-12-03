import Icon from "../icons/Icon.jsx";
import {cn} from "../../utils/styles/ClassNameUtility.js";

// The points icon and an amount, used for every points figure. Fixed-width digits keep columns of costs
// lined up and stop the icon shifting as a total changes.
export default function Points({value, size = 11, className}) {
    return (
        <span className={cn("inline-flex items-center gap-1 font-mono tabular-nums", className)}>
            <Icon name="points" size={size} className="flex-none" />
            {value}
        </span>
    );
}
