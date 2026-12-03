import {keyLabel, resolveKeys} from "../../../../utils/keybindings/KeybindingUtility.js";
import {useModal} from "../../../../hooks/modals/useModal.js";
import {button, card, iconButton, overlay, menuTitle} from "../../../../constants/styles/VariantConstants.js";
import Icon from "../../../../components/icons/Icon.jsx";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// In-game command reference. Reads the live key bindings so rebinds show through,
// and lays out every control the map surface responds to — including the ones
// nothing else advertises, like camera pan and shift-click to bulk-order or
// place several. Toggle with the ? key; Esc or ? closes it.

// A single keycap. `mouse` renders a wider pill for pointer actions (L-Click,
// Scroll) so they read apart from keyboard keys.
function Key({children, mouse}) {
    return (
        <span
            className={cn(
                "min-w-[22px] h-[23px] py-0 px-[7px] inline-flex items-center justify-center border border-line-2 bg-sunk text-text font-mono text-[11.5px] leading-none whitespace-nowrap",
                mouse && "mouse text-dim text-[10.5px]",
            )}
        >
            {children}
        </span>
    );
}

// Render a row's key list: keycaps joined by "+" (chord) or a thin separator.
function Keys({combo, chord}) {
    return (
        <span className="db-ctrl-keys flex items-center gap-[3px] shrink-0">
            {combo.map((k, i) => (
                <span key={i} className="db-kbd-wrap inline-flex items-center gap-[3px]">
                    {i > 0 && (
                        <span className={chord ? "db-kbd-plus text-faint text-[11px]" : "db-kbd-sep w-0.5"}>
                            {chord ? "+" : ""}
                        </span>
                    )}
                    <Key mouse={k.mouse}>{k.label}</Key>
                </span>
            ))}
        </span>
    );
}

const cap = (label) => ({label});
const mouse = (label) => ({label, mouse: true});

export default function ControlsOverlay({keys, onClose}) {
    const K = resolveKeys(keys);
    const ref = useModal(onClose);

    const groups = [
        {
            h: "Command Drawers",
            rows: [
                {label: "Build", combo: [cap(keyLabel(K.production))]},
                {label: "Plan", combo: [cap(keyLabel(K.battle))]},
                {label: "Talks", combo: [cap(keyLabel(K.diplomacy))]},
                {label: "Nation", combo: [cap(keyLabel(K.nation))]},
                {label: "Goals", combo: [cap(keyLabel(K.goals))]},
                {label: "Log", combo: [cap(keyLabel(K.log))]},
                {label: "Players (hold to show)", combo: [cap("Tab")]},
            ],
        },
        {
            h: "Time Control",
            rows: [
                {label: "Pause / resume", combo: [cap(keyLabel(K.pause))]},
                {label: "Slow down · speed up", combo: [cap(keyLabel(K.speedDown)), cap(keyLabel(K.speedUp))]},
                {label: "Set a speed directly", combo: [mouse("Status Strip")]},
            ],
        },
        {
            h: "Camera",
            rows: [
                {
                    label: "Pan map / rotate globe",
                    combo: [
                        cap(keyLabel(K.panUp)),
                        cap(keyLabel(K.panLeft)),
                        cap(keyLabel(K.panDown)),
                        cap(keyLabel(K.panRight)),
                    ],
                },
                {label: "Pan (drag)", combo: [mouse("L-Drag")]},
                {label: "Zoom in · out", combo: [cap(keyLabel(K.zoomIn)), cap(keyLabel(K.zoomOut))]},
                {label: "Zoom (scroll)", combo: [mouse("Scroll")]},
                {label: "Globe / flat view", combo: [mouse("Layer Toggles")]},
            ],
        },
        {
            h: "Units & Orders",
            rows: [
                {label: "Place a hotbar unit", combo: [cap("1"), cap("2"), cap("…"), cap("8")]},
                {label: "Select friendly unit", combo: [mouse("L-Click")]},
                {label: "Unit / city orders", combo: [mouse("R-Click")]},
                {label: "Sail selected ship", combo: [mouse("R-Click"), mouse("open water")], chord: false},
                {label: "March selected force", combo: [mouse("R-Click"), mouse("land")], chord: false},
                {label: "Pin a target (bookmark)", combo: [mouse("R-Click"), mouse("→ Pin")], chord: false},
            ],
        },
        {
            h: "Shortcuts",
            rows: [
                {label: "Place several without reselecting", combo: [cap("Shift"), mouse("L-Click")], chord: true},
                {label: "Order ×5 (munitions / aircraft)", combo: [cap("Shift"), mouse("Click")], chord: true},
                {label: "Cancel targeting · back out", combo: [cap("Esc")]},
                {label: "Close the open drawer", combo: [cap("Esc")]},
                {label: "Pause menu", combo: [cap("Esc")]},
                {label: "This reference", combo: [cap("?")]},
            ],
        },
    ];

    return (
        <div className={overlay({placement: "center"})} onClick={onClose}>
            <div
                className={cn(
                    card(),
                    "db-controls db-card-scroll w-[min(760px,94vw)] max-h-[88vh] overflow-y-auto text-left",
                )}
                role="dialog"
                aria-modal="true"
                aria-labelledby="db-controls-title"
                tabIndex={-1}
                ref={ref}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="db-card-head">
                    <div>
                        <div className={menuTitle({sm: true})} id="db-controls-title">
                            Controls
                        </div>
                        <div className="db-controls-sub text-[12px] text-dim mt-1.5">
                            Command reference. Rebind any key in Settings.
                        </div>
                    </div>
                    <button className={iconButton()} onClick={onClose} title="Close (Esc)" aria-label="Close controls">
                        <Icon name="close" size={15} />
                    </button>
                </div>
                <div className="db-controls-grid grid grid-cols-1 sm:grid-cols-2 gap-x-[34px] gap-y-1 mb-5">
                    {groups.map((g) => (
                        <div className="db-ctrl-group [break-inside:avoid]" key={g.h}>
                            <div className="db-ctrl-group-h text-[12px] font-semibold text-text mt-3.5 mb-1.5 pb-[5px] border-b border-hair">
                                {g.h}
                            </div>
                            {g.rows.map((r) => (
                                <div
                                    className="db-ctrl-row flex items-center justify-between gap-3 py-[5px] text-[13px] text-dim"
                                    key={r.label}
                                >
                                    <span className="db-ctrl-lbl min-w-0">{r.label}</span>
                                    <Keys combo={r.combo} chord={r.chord ?? false} />
                                </div>
                            ))}
                        </div>
                    ))}
                </div>
                <div className="flex justify-end pt-4 border-t border-hair">
                    <button className={button({variant: "primary"})} onClick={onClose}>
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
}
