import Icon from "../../../../components/icons/Icon.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// Opens or folds a HUD panel that starts folded on a small window.
export default function FoldButton({open, onToggle, label, className}) {
    const name = `${open ? "Fold" : "Open"} the ${label}`;
    return (
        <button
            type="button"
            className={cn(
                "absolute right-[7px] grid place-items-center w-6 h-6 text-faint transition-colors duration-[var(--dur-fast)] hover:text-text",
                className,
            )}
            onClick={onToggle}
            aria-expanded={open}
            aria-label={name}
            title={name}
        >
            <Icon name="chevron-down" size={15} className={cn(open && "rotate-180")} />
        </button>
    );
}
