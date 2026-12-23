import {useEffect, useRef, useState} from "react";
import {AUTOSAVE, deleteSave, listSaves} from "../../services/saves/SaveService.js";
import {useModal} from "../../hooks/modals/useModal.js";
import {button, card, miniButton, overlay, menuTitle} from "../../constants/styles/VariantConstants.js";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {fmtStamp} from "../../utils/formatting/FormatUtility";

const CONFIRM_MS = 4000;

export default function SaveLoadPanel({mode, onSave, onLoad, onClose}) {
    const [, force] = useState(0);
    const [confirmSlot, setConfirmSlot] = useState(null);
    const confirmTimerRef = useRef(null);
    const ref = useModal(onClose);
    const saves = listSaves();
    const slots = ["1", "2", "3"];
    const fmt = (m) => (m?.at ? fmtStamp(m.at) : "Empty");
    const auto = saves.find((x) => x.slot === AUTOSAVE);
    const titleId = "db-saveload-title";

    useEffect(() => () => clearTimeout(confirmTimerRef.current), []);

    const requestDelete = (slot) => {
        clearTimeout(confirmTimerRef.current);
        if (confirmSlot === slot) {
            setConfirmSlot(null);
            deleteSave(slot);
            force((t) => t + 1);
            return;
        }
        setConfirmSlot(slot);
        confirmTimerRef.current = setTimeout(() => setConfirmSlot(null), CONFIRM_MS);
    };

    return (
        <div className={overlay({placement: "center"})} onClick={onClose}>
            <div
                className={cn(card({size: "wide"}), "text-left")}
                ref={ref}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="db-card-head">
                    <div className={menuTitle({sm: true})} id={titleId}>
                        {mode === "save" ? "Save Game" : "Load Game"}
                    </div>
                </div>
                <div className="db-savelist flex flex-col gap-2 mt-1.5" role="list" aria-labelledby={titleId}>
                    {slots.map((slot) => {
                        const s = saves.find((x) => x.slot === slot);
                        const summary = s
                            ? `Slot ${slot}: ${s.meta.playerName || "?"} · ${s.meta.nations || "?"} Powers · ${fmt(s.meta)}`
                            : `Slot ${slot}: Empty`;
                        const confirming = confirmSlot === slot;
                        return (
                            <div
                                key={slot}
                                className="db-saverow flex items-center gap-2 py-2.5 px-3 bg-bg-2 border border-line rounded-sm"
                                role="listitem"
                                aria-label={summary}
                            >
                                <div className="db-saveinfo flex-1 flex flex-col min-w-0">
                                    <b className="text-sm font-semibold">Slot {slot}</b>
                                    <span
                                        className={cn(
                                            "text-[12px] whitespace-nowrap overflow-hidden text-ellipsis",
                                            s?.outdated ? "text-danger" : "text-dim",
                                        )}
                                    >
                                        {s
                                            ? s.outdated
                                                ? "Outdated save, cannot be played"
                                                : `${s.meta.playerName || "?"} · ${s.meta.nations || "?"} Powers · ${fmt(s.meta)}`
                                            : "Empty"}
                                    </span>
                                </div>
                                {mode === "save" ? (
                                    <button
                                        className={miniButton()}
                                        aria-label={`Save to slot ${slot}`}
                                        onClick={() => {
                                            onSave(slot);
                                            force((t) => t + 1);
                                        }}
                                    >
                                        Save
                                    </button>
                                ) : (
                                    <button
                                        className={miniButton()}
                                        disabled={!s || s.outdated}
                                        aria-label={`Load slot ${slot}`}
                                        onClick={() => s && !s.outdated && onLoad(slot)}
                                    >
                                        Load
                                    </button>
                                )}
                                {s && (
                                    <button
                                        className={miniButton({danger: true})}
                                        aria-label={confirming ? `Confirm delete slot ${slot}` : `Delete slot ${slot}`}
                                        onClick={() => requestDelete(slot)}
                                    >
                                        {confirming ? "Confirm?" : "Delete"}
                                    </button>
                                )}
                            </div>
                        );
                    })}
                    {auto && mode === "load" && (
                        <div
                            className="db-saverow flex items-center gap-2 py-2.5 px-3 bg-bg-2 border border-line rounded-sm"
                            role="listitem"
                            aria-label={`Autosave: ${fmt(auto.meta)}`}
                        >
                            <div className="db-saveinfo flex-1 flex flex-col min-w-0">
                                <b className="text-sm font-semibold">Autosave</b>
                                <span
                                    className={cn(
                                        "text-[12px] whitespace-nowrap overflow-hidden text-ellipsis",
                                        auto.outdated ? "text-danger" : "text-dim",
                                    )}
                                >
                                    {auto.outdated ? "Outdated save, cannot be played" : fmt(auto.meta)}
                                </span>
                            </div>
                            <button
                                className={miniButton()}
                                disabled={auto.outdated}
                                aria-label="Load autosave"
                                onClick={() => !auto.outdated && onLoad(AUTOSAVE)}
                            >
                                Load
                            </button>
                        </div>
                    )}
                </div>
                <div className="flex justify-end mt-[18px] pt-4 border-t border-hair">
                    <button className={button()} onClick={onClose}>
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
}
