import StatusStrip from "./StatusStrip.jsx";
import Dock from "./Dock.jsx";
import Drawer from "./Drawer.jsx";
import AlertStack from "./AlertStack.jsx";
import CommandDeck from "./CommandDeck.jsx";
import LayerToggles from "./LayerToggles.jsx";
import EventLog from "./EventLog.jsx";
import ObjectiveTracker from "./ObjectiveTracker.jsx";
import NationPanel from "./NationPanel.jsx";
import PinnedBar from "./PinnedBar.jsx";
import AdjustablePanel from "./AdjustablePanel.jsx";
import HUDLayoutMenu from "./HUDLayoutMenu.jsx";
import BattlePlanPanel from "../drawer/BattlePlanPanel.jsx";
import GoalsPanel from "../drawer/GoalsPanel.jsx";
import LogPanel from "../drawer/LogPanel.jsx";
import ProductionPanel from "../drawer/ProductionPanel.jsx";
import DiplomacyPanel from "../drawer/DiplomacyPanel.jsx";
import TitleBarDrag from "../../../../components/app-shell/TitleBarDrag.jsx";
import {HUD_PANELS} from "../../../../services/hud/HUDLayoutService.js";
import {miniButton} from "../../../../constants/styles/VariantConstants.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import {UNITS} from "../../../../models/worlds/World.js";

// The desktop shell, where the status strip doubles as the window's title bar.
const DESKTOP = typeof window !== "undefined" && !!window.dbShell;

// A targeting prompt in the lane over the map: what the next click will do, and
// the control that calls it off.
const PROMPT =
    "flex items-center gap-[10px] bg-panel border border-line-2 text-text py-2 px-[14px] text-[13px] backdrop-blur-[10px] pointer-events-auto motion-safe:animate-[dbPop_200ms_var(--ease-out)]";

// What the drawer is called when the dock opens it, for the region label.
const DRAWER_LABEL = {
    production: "Build",
    battle: "Plan",
    diplomacy: "Talks",
    nation: "Nation",
    goals: "Goals",
    log: "Log",
};

// Every panel around the map: status strip, dock and drawer, alerts and prompts, objectives, command
// deck, event log and layer row.
export default function GameHUD({
    w,
    api,
    net,
    mySlot,
    myNation,
    keys,
    meBadge,
    view,
    hudLayout,
    bp,
    movingUnit,
    isSea,
    flash,
    goPin,
    armPlacing,
    toggleLayer,
    globe,
    onToggleGlobe,
    onPause,
    onLeave,
}) {
    const {
        panel,
        setPanel,
        placing,
        setPlacing,
        moving,
        setMoving,
        following,
        setFollowing,
        setSelUnit,
        disembarkId,
        setDisembarkId,
        layers,
        pins,
        setPins,
        setCountryPopupSlot,
        err,
        spectating,
        eliminated,
        hudHidden,
    } = view;
    const {layout: hud, update: setHud, resetPanel: resetHudPanel, resetAll: resetHudAll} = hudLayout;

    return (
        <>
            {/* 1 Status strip. On desktop it is also the window's drag handle, so the plain
                band stands in when it is hidden or moved. */}
            {DESKTOP && (hud.strip.hidden || hud.strip.dy >= 34) && <TitleBarDrag />}
            <AdjustablePanel
                panel={hud.strip}
                onChange={(p) => setHud("strip", p)}
                onReset={() => resetHudPanel("strip")}
                label="Status Strip"
                origin="top center"
                resizeDir={{x: 0, y: 1}}
                clickThrough
                edgeSnap={false}
                className="absolute inset-x-0 top-0 z-6"
                contentClass="w-full"
                tabAlign="center"
            >
                <StatusStrip
                    world={w}
                    api={api}
                    myNation={myNation}
                    mySlot={mySlot}
                    keys={keys}
                    online={!!net}
                    meBadge={meBadge}
                />
            </AdjustablePanel>

            {/* 3 Dock and its one drawer. Fixed furniture: the dock is the only
                way into five of the six command screens, so neither moves. */}
            {!hudHidden && (
                <Dock
                    panel={panel}
                    keys={keys}
                    onPanel={(id) => setPanel((p) => (p === id ? null : id))}
                    onPause={onPause}
                />
            )}
            {!hudHidden && panel && (
                <Drawer label={DRAWER_LABEL[panel]}>
                    {panel === "production" && (
                        <ProductionPanel
                            world={w}
                            api={api}
                            mySlot={mySlot}
                            placing={placing}
                            setPlacing={(t) => {
                                setPlacing(t);
                                setMoving(null);
                                setSelUnit(null);
                            }}
                            onClose={() => setPanel(null)}
                        />
                    )}
                    {panel === "battle" && (
                        <BattlePlanPanel world={w} mySlot={mySlot} bp={bp} onClose={() => setPanel(null)} />
                    )}
                    {panel === "diplomacy" && (
                        <DiplomacyPanel
                            world={w}
                            api={api}
                            mySlot={mySlot}
                            online={!!net}
                            players={net?.players}
                            onClose={() => setPanel(null)}
                        />
                    )}
                    {panel === "nation" && (
                        <NationPanel
                            world={w}
                            mySlot={mySlot}
                            myNation={myNation}
                            onFocus={goPin}
                            onClose={() => setPanel(null)}
                        />
                    )}
                    {panel === "goals" && (
                        <GoalsPanel world={w} api={api} mySlot={mySlot} flash={flash} onClose={() => setPanel(null)} />
                    )}
                    {panel === "log" && (
                        <LogPanel world={w} mySlot={mySlot} onFocus={goPin} onClose={() => setPanel(null)} />
                    )}
                </Drawer>
            )}

            {/* 2 Alerts, targeting prompt and last rejection. The lane moves right when a drawer
                opens and stops before the objective tracker, so nothing overlaps. */}
            <div
                className={cn(
                    "absolute top-[66px] right-[372px] z-7 flex flex-col items-center gap-2 pointer-events-none",
                    panel && !hudHidden ? "left-[480px]" : "left-[88px]",
                )}
            >
                {!hudHidden && (
                    <AlertStack
                        world={w}
                        api={api}
                        mySlot={mySlot}
                        onOpenPanel={setPanel}
                        onOpenCountry={setCountryPopupSlot}
                        flash={flash}
                    />
                )}
                {eliminated && spectating && (
                    <div className={PROMPT} role="status" aria-live="polite">
                        <span className="text-dim">Spectating</span>
                        <button className={miniButton()} onClick={onLeave}>
                            Leave
                        </button>
                    </div>
                )}
                {moving && (
                    <div className={PROMPT} role="status" aria-live="polite">
                        {UNITS[movingUnit?.type]?.navalSpeed
                            ? "Set sail: click an open-ocean destination."
                            : UNITS[movingUnit?.type]?.landSpeed
                              ? "March: click a land destination."
                              : isSea(movingUnit?.type)
                                ? "Relocating: click in your coastal waters."
                                : "Relocating: click inside your territory, on land."}
                        <button className={miniButton()} onClick={() => setMoving(null)}>
                            Cancel
                        </button>
                    </div>
                )}
                {following && (
                    <div className={PROMPT} role="status" aria-live="polite">
                        Follow: click one of your ships to keep station on.
                        <button className={miniButton()} onClick={() => setFollowing(null)}>
                            Cancel
                        </button>
                    </div>
                )}
                {disembarkId && (
                    <div className={PROMPT} role="status" aria-live="polite">
                        Landing: click a coastal point inside your territory.
                        <button className={miniButton()} onClick={() => setDisembarkId(null)}>
                            Cancel
                        </button>
                    </div>
                )}
                {err && (
                    <div
                        className={cn(
                            "bg-panel-2 border text-text py-[9px] px-[18px] text-[12.5px] backdrop-blur-[8px] motion-safe:animate-[dbPop_200ms_var(--ease-out)]",
                            err.kind === "err" ? "border-danger" : "border-line-2",
                        )}
                        role="alert"
                        aria-live={err.kind === "err" ? "assertive" : "polite"}
                    >
                        {err.msg}
                    </div>
                )}
            </div>

            {/* 4 The right column: the objective tracker over the player's pins. */}
            <div className="absolute top-[66px] right-4 z-5 flex flex-col items-end gap-2">
                {!hudHidden && (
                    <AdjustablePanel
                        panel={hud.tracker}
                        onChange={(p) => setHud("tracker", p)}
                        onReset={() => resetHudPanel("tracker")}
                        label="Objective Tracker"
                        origin="top right"
                        resizeDir={{x: -1, y: 1}}
                        className="relative"
                        tabAlign="right"
                    >
                        <ObjectiveTracker world={w} mySlot={mySlot} onOpenGoals={() => setPanel("goals")} />
                    </AdjustablePanel>
                )}
                <PinnedBar
                    pins={pins}
                    onGo={goPin}
                    onRemove={(key) => setPins((p) => p.filter((x) => x.key !== key))}
                />
            </div>

            {/* 5 Command deck: the stockpile, the hotbar, and what the line is
                turning out. It owns the bottom band right of the drawer. */}
            {!hudHidden && (
                <AdjustablePanel
                    panel={hud.deck}
                    onChange={(p) => setHud("deck", p)}
                    onReset={() => resetHudPanel("deck")}
                    label="Command Deck"
                    origin="bottom center"
                    resizeDir={{x: 0, y: -1}}
                    className="absolute left-[480px] right-[440px] bottom-4 z-5 max-[1919px]:right-4"
                    contentClass="w-full"
                    tabAlign="center"
                >
                    <CommandDeck world={w} mySlot={mySlot} myNation={myNation} placing={placing} onPlace={armPlacing} />
                </AdjustablePanel>
            )}

            {/* 9 The corner log: the last three events. The Log drawer holds the rest. */}
            <AdjustablePanel
                panel={hud.log}
                onChange={(p) => setHud("log", p)}
                onReset={() => resetHudPanel("log")}
                label="Event Log"
                origin="bottom left"
                resizeDir={{x: 1, y: -1}}
                className="absolute left-[88px] bottom-4 z-5"
                tabAlign="left"
            >
                <EventLog world={w} mySlot={mySlot} />
            </AdjustablePanel>

            {/* 7 Layer row and HUD hub. The hub is outside the movable panels so it stays when
                they are hidden; both move above the deck on narrow windows. */}
            <div className="absolute right-4 bottom-4 z-6 flex items-end gap-2 max-[1919px]:bottom-[128px]">
                <AdjustablePanel
                    panel={hud.layers}
                    onChange={(p) => setHud("layers", p)}
                    onReset={() => resetHudPanel("layers")}
                    label="Layer Toggles"
                    origin="bottom right"
                    resizeDir={{x: -1, y: -1}}
                    className="relative"
                    tabAlign="right"
                >
                    <LayerToggles layers={layers} onToggle={toggleLayer} globe={globe} onGlobe={onToggleGlobe} />
                </AdjustablePanel>
                <HUDLayoutMenu
                    layout={hud}
                    onToggle={setHud}
                    onResetAll={resetHudAll}
                    panels={net ? HUD_PANELS : HUD_PANELS.filter((p) => !p.online)}
                />
            </div>
        </>
    );
}
