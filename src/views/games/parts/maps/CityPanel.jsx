// The card for the selected city: its state, what is coming at it and what covers it.
import {falloutDoseAt, FALLOUT, haversine, vitalityOf} from "../../../../models/worlds/World.js";
import {fmtPop} from "../../../../utils/formatting/FormatUtility.js";
import {friendlyBatteries} from "../../../../utils/strikes/StrikeUtility.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import Icon from "../../../../components/icons/Icon.jsx";
import Meter from "../../../../components/stats/Meter.jsx";

function Row({label, value, tone}) {
    return (
        <div className="flex items-baseline justify-between gap-3 py-[7px] border-t border-line text-[13px]">
            <span className="text-dim">{label}</span>
            <b className={cn("font-mono font-semibold tabular-nums", tone)}>{value}</b>
        </div>
    );
}

export default function CityPanel({city, w, mySlot, ownerName, color, strikes, onClose}) {
    const health = vitalityOf(city);
    const fallout = falloutDoseAt(w, city.lng, city.lat);
    const inbound = strikes.inbound.find((g) => g.targetId === city.id);
    const outbound = strikes.outbound.find((g) => g.targetId === city.id);
    const reaches = (b) => {
        const km = haversine(b.lng, b.lat, city.lng, city.lat);
        return km <= b.km && km >= b.minKm;
    };
    const covering = city.slot === mySlot && friendlyBatteries(w, mySlot).filter(reaches).length;
    return (
        <div
            role="region"
            aria-label="Selected city"
            className="flex-none px-4 pt-3 pb-3 bg-panel border-l border-b border-line pointer-events-auto"
        >
            <div className="flex items-start gap-3">
                <i className="mt-[7px] w-[10px] h-[10px] flex-none" style={{background: color}} aria-hidden="true" />
                <div className="flex-1 min-w-0">
                    <b className="flex items-center gap-[6px] font-cond text-[19px] font-semibold leading-[1.2]">
                        <span className="truncate">{city.name}</span>
                        {!!city.cap && <Icon name="star" size={13} className="flex-none" title="Capital" />}
                    </b>
                    <small className="block text-[12px] leading-[1.4] text-dim truncate">
                        {[city.state, city.slot === mySlot ? "Yours" : ownerName].filter(Boolean).join(" · ")}
                    </small>
                </div>
                <button
                    type="button"
                    className="flex-none grid place-items-center w-7 h-7 -mr-2 text-faint hover:text-text"
                    onClick={onClose}
                    aria-label="Close"
                >
                    <Icon name="close" size={13} />
                </button>
            </div>
            <div className="flex items-baseline justify-between mt-3 text-[13px]">
                <span className="text-dim">Integrity</span>
                <b className="font-mono font-semibold tabular-nums">
                    {Math.max(0, Math.round(city.hp))}/{city.maxHp}
                </b>
            </div>
            <Meter
                frac={health}
                fillClass={health <= 0.35 ? "bg-danger" : "bg-accent"}
                ariaLabel="Integrity"
                className="mt-[6px] mb-3 h-[4px]"
            />
            <Row label="Population" value={fmtPop(city.pop * health)} />
            {inbound && (
                <>
                    <Row
                        label="Inbound"
                        value={`${inbound.ids.length} · lands in ${Math.ceil(inbound.eta)}s`}
                        tone="text-red"
                    />
                    <Row label="Interceptors Rising" value={inbound.interceptors} tone="text-cyan" />
                </>
            )}
            {covering !== false && <Row label="Batteries in Range" value={covering} />}
            {outbound && (
                <Row label="Your Strike" value={`${outbound.ids.length} · lands in ${Math.ceil(outbound.eta)}s`} />
            )}
            {fallout.remain > 0 && (
                <Row
                    label="Fallout"
                    value={`−${(fallout.dose * FALLOUT.dmgPerSec).toFixed(1)} hp/s · ${Math.ceil(fallout.remain)}s`}
                    tone="text-red"
                />
            )}
        </div>
    );
}
