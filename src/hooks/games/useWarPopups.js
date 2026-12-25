// Which war notice is waiting for the player, and the single-player pause while one is up.
import {useEffect, useRef} from "react";
import {useWarAlerts} from "./useWarAlerts.js";

export function useWarPopups({w, net, api, mySlot}) {
    // In single-player, a war popup pauses the game until closed, unless it was already
    // paused. Online matches never pause.
    const hasWarPopup = (w.warPopups?.length ?? 0) > 0;
    // A war declared on the player shows the same popup (useWarAlerts) and also pauses
    // single-player.
    const {alerts: warAlerts, dismiss: dismissWarAlert} = useWarAlerts({w, mySlot});
    const warAlert = warAlerts[0];
    // Online alliance offers go to everyone in pendingAlliance, since the match host can't
    // message one player. Each client shows only the offer meant for it.
    const allyOffer = net ? w.pendingAlliance?.find((o) => o.to === mySlot) : null;
    const allyOfferPop = allyOffer
        ? {id: `ally-offer-${allyOffer.from}`, kind: "ally-offer", foe: allyOffer.from}
        : null;
    const pauseForPopup = hasWarPopup || warAlerts.length > 0;
    const warAutoPaused = useRef(false);
    useEffect(() => {
        if (net) return; // online: never pause
        if (pauseForPopup && !w.paused) {
            warAutoPaused.current = true;
            api.pause();
        } else if (!pauseForPopup && warAutoPaused.current) {
            warAutoPaused.current = false;
            api.play();
        }
    }, [pauseForPopup, net]); // eslint-disable-line react-hooks/exhaustive-deps

    return {hasWarPopup, warAlert, dismissWarAlert, allyOfferPop};
}
