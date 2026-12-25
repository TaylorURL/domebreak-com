import AdjustablePanel from "../hud/AdjustablePanel.jsx";
import ChatBox from "../hud/ChatBox.jsx";
import WarOutcomeModal from "../hud/WarOutcomeModal.jsx";
import PlayerListOverlay from "./PlayerListOverlay.jsx";
import CountryInfoPopup from "./CountryInfoPopup.jsx";
import {button, overlay, card, sub} from "../../../../constants/styles/VariantConstants.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";

// What opens over the map and HUD: chat, war notices, the elimination and outcome screens, the
// scoreboard and a country's dossier. Later ones cover earlier ones.
export default function GameOverlays({
    w,
    api,
    net,
    mySlot,
    myNation,
    view,
    hudLayout,
    overlayOpen,
    warPopups,
    onPause,
    onLeave,
}) {
    const {
        playerListOpen,
        setPlayerListOpen,
        countryPopupSlot,
        setCountryPopupSlot,
        spectating,
        setSpectating,
        eliminated,
    } = view;
    const {layout: hud, update: setHud, resetPanel: resetHudPanel} = hudLayout;
    const {hasWarPopup, warAlert, dismissWarAlert, allyOfferPop} = warPopups;

    return (
        <>
            {/* Online chat. It stays after the war ends so players can still talk on the
                outcome screen. */}
            {net && (
                <AdjustablePanel
                    panel={hud.comms}
                    onChange={(p) => setHud("comms", p)}
                    onReset={() => resetHudPanel("comms")}
                    label="Comms"
                    origin="bottom right"
                    resizeDir={{x: -1, y: -1}}
                    className="absolute bottom-[72px] right-4 z-6 max-[1919px]:bottom-[184px]"
                    tabAlign="right"
                >
                    <ChatBox net={net} mySlot={mySlot} overlayOpen={overlayOpen} />
                </AdjustablePanel>
            )}
            {!w.over && !net && hasWarPopup && <WarOutcomeModal world={w} api={api} />}
            {!w.over && net && allyOfferPop && <WarOutcomeModal world={w} api={api} pop={allyOfferPop} />}
            {/* War-declaration heads-up, behind any offer/outcome modal so only one shows. */}
            {!w.over && warAlert && !((!net && hasWarPopup) || (net && allyOfferPop)) && (
                <WarOutcomeModal world={w} api={api} pop={warAlert} onDismiss={() => dismissWarAlert(warAlert.id)} />
            )}
            {/* Knocked out while the war goes on: choose to spectate without the HUD or
                leave to the menu. */}
            {eliminated && !spectating && (
                <div
                    className={overlay({placement: "center"})}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="db-eliminated-title"
                >
                    <div className={cn(card({size: "wide"}), "motion-safe:animate-[dbPop_240ms_var(--ease-out)]")}>
                        <div
                            id="db-eliminated-title"
                            className="text-[34px] font-semibold tracking-tight text-center mb-3 text-danger"
                        >
                            Eliminated
                        </div>
                        <p className={sub()}>
                            {myNation?.name || "Your nation"} has fallen. The war goes on without you.
                        </p>
                        <div className="flex gap-2">
                            <button className={cn(button(), "flex-1")} onClick={() => setSpectating(true)}>
                                Spectate
                            </button>
                            <button className={cn(button({variant: "primary"}), "flex-1")} onClick={onLeave}>
                                Leave
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {w.over && (
                <div
                    className={overlay({placement: "center"})}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="db-outcome-title"
                >
                    <div className={cn(card({size: "wide"}), "motion-safe:animate-[dbPop_240ms_var(--ease-out)]")}>
                        <div
                            id="db-outcome-title"
                            className={cn(
                                "text-[34px] font-semibold tracking-tight text-center mb-3",
                                w.winnerSlot === mySlot
                                    ? "text-good"
                                    : w.winnerSlot === null
                                      ? "text-dim"
                                      : "text-danger",
                            )}
                        >
                            {w.winnerSlot === mySlot ? "Victory" : w.winnerSlot === null ? "Annihilation" : "Defeated"}
                        </div>
                        <p className={sub()}>
                            {w.winnerSlot === mySlot ? "You are the last power standing." : "The war is over."}
                        </p>
                        <button className={cn(button({variant: "primary"}), "w-full")} onClick={onPause}>
                            Menu
                        </button>
                    </div>
                </div>
            )}
            {/* After the outcome modal, so holding Tab still shows the scoreboard at match end. */}
            {playerListOpen && (
                <PlayerListOverlay
                    world={w}
                    mySlot={mySlot}
                    players={net?.players}
                    onOpenCountry={setCountryPopupSlot}
                    onClose={() => setPlayerListOpen(false)}
                />
            )}
            {countryPopupSlot != null && (
                <CountryInfoPopup
                    world={w}
                    api={api}
                    mySlot={mySlot}
                    online={!!net}
                    targetSlot={countryPopupSlot}
                    players={net?.players}
                    onClose={() => setCountryPopupSlot(null)}
                />
            )}
        </>
    );
}
