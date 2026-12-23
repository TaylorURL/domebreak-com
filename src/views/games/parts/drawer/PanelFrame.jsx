// DrawerScreen is not a modal, since the map beside it stays usable. PanelFrame is the
// modal for the country popup, closed with Esc.
import {useModal} from "../../../../hooks/modals/useModal.js";
import {iconButton} from "../../../../constants/styles/VariantConstants.js";
import Icon from "../../../../components/icons/Icon.jsx";
import UnitIcon from "../../../../components/icons/UnitIcon.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// The header every drawer screen carries. `caption` is the dim line at the
// right; wrap its figures in <b> so they set in mono against the sentence.
function DrawerHead({title, caption, onClose, id}) {
    return (
        <div className="flex items-center gap-3 flex-none px-3 h-[42px] border-b border-line">
            <h3 className="m-0 font-cond font-semibold text-[17px] leading-[1.2] text-text truncate" id={id}>
                {title}
            </h3>
            {caption && (
                <span className="db-cap ml-auto flex-none font-cond text-[13px] leading-[1.3] text-dim text-right whitespace-nowrap">
                    {caption}
                </span>
            )}
            {onClose && (
                <button
                    className={cn(
                        iconButton(),
                        "flex-none w-[26px] h-[26px] ml-auto border-transparent text-dim",
                        caption && "ml-0",
                    )}
                    onClick={onClose}
                    title="Close"
                    aria-label="Close"
                >
                    <Icon name="close" size={14} />
                </button>
            )}
        </div>
    );
}

// The drawer's tab row. `items` is [{id, label, icon}]; the active one takes the accent's blue rule underneath.
// Tabs with icons stay on one line: only the active one spells out its name.
export function DrawerTabs({items, value, onChange, label}) {
    return (
        <div className="db-tabs flex-none" role="tablist" aria-label={label}>
            {items.map((t) => (
                <button
                    key={t.id}
                    className={cn("db-tab", t.icon && "with-icon")}
                    role="tab"
                    aria-selected={value === t.id}
                    aria-label={t.label}
                    title={t.icon ? t.label : undefined}
                    onClick={() => onChange(t.id)}
                >
                    {t.icon && <UnitIcon name={t.icon} size={20} />}
                    {(!t.icon || value === t.id) && t.label}
                </button>
            ))}
        </div>
    );
}

export function DrawerScreen({title, caption, onClose, tabs, children, foot, labelledBy}) {
    return (
        <div className="db-drawer-screen flex flex-col h-full min-h-0" role="region" aria-labelledby={labelledBy}>
            <DrawerHead title={title} caption={caption} onClose={onClose} id={labelledBy} />
            {tabs}
            <div className="db-scroll flex-1 min-h-0 overflow-y-auto">{children}</div>
            {foot && <div className="flex-none border-t border-line">{foot}</div>}
        </div>
    );
}

export default function PanelFrame({title, caption, subtitle, onClose, children, foot, wide}) {
    const ref = useModal(onClose);

    return (
        <div
            className="absolute inset-0 z-40 flex bg-[rgba(0,0,0,0.66)] p-[clamp(10px,2vw,44px)] [-webkit-app-region:no-drag]"
            ref={ref}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="db-screenframe-title"
        >
            <div
                className={cn(
                    "db-screen relative flex flex-col flex-1 min-w-0 m-auto max-h-full max-w-[560px] overflow-hidden motion-safe:animate-[dbRowIn_240ms_var(--ease-out)_both]",
                    wide && "max-w-[1120px]",
                )}
            >
                <DrawerHead title={title} caption={caption ?? subtitle} onClose={onClose} id="db-screenframe-title" />
                <div className="db-scroll flex-1 min-h-0 overflow-y-auto p-4">{children}</div>
                {foot && <div className="flex-none border-t border-line">{foot}</div>}
            </div>
        </div>
    );
}
