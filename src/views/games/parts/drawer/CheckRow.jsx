import Icon from "../../../../components/icons/Icon.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// One row of the drawer's pick lists: a box, a label, and a figure at the end.
export default function CheckRow({on, onClick, title, children, tail}) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={title}
            role="checkbox"
            aria-checked={on}
            className={cn(
                "flex items-center gap-[10px] w-full px-[10px] py-2 border text-left transition-[border-color,background-color] duration-[var(--dur-fast)] ease-out-db",
                on ? "border-accent bg-accent-soft" : "border-line hover:border-line-2",
            )}
        >
            <span
                className={cn(
                    "flex-none w-[15px] h-[15px] grid place-items-center border",
                    on ? "border-accent text-text" : "border-line-2 text-transparent",
                )}
                aria-hidden="true"
            >
                <Icon name="check" size={11} strokeWidth={2.4} />
            </span>
            {children}
            {tail}
        </button>
    );
}
