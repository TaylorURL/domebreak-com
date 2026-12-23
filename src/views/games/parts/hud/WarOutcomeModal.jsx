// Shows the first of world.warPopups, which WarResolution.js adds only for wars the
// player is in. An "offer" asks to accept or decline; every other kind just informs.
import {nationName} from "../../../../models/worlds/World.js";
import {useModal} from "../../../../hooks/modals/useModal.js";
import {button, overlay} from "../../../../constants/styles/VariantConstants.js";
import {cn} from "../../../../utils/styles/ClassNameUtility.js";
import Flag from "../../../../components/icons/Flag.jsx";

// Text for each kind. `foe` is the enemy's name; `danger` cards (a new war or a loss) get a
// red edge, the rest blue.
function content(kind, foe) {
    switch (kind) {
        case "victory":
            return {
                title: "Victory",
                body: `${foe} has surrendered. Every territory you occupied is yours to keep.`,
            };
        case "defeat":
            return {
                title: "Defeat",
                danger: true,
                body: `You have surrendered to ${foe}. The land they occupied is lost, and your nation is shaken for a year to come.`,
            };
        case "whitepeace":
            return {
                title: "White peace",
                body: `You and ${foe} agree to end the war. All occupied territory returns to its rightful owner, so no ground changes hands.`,
            };
        case "offer":
            return {
                title: "Peace offer",
                body: `${foe} offers a white peace: end the war now, with both sides returning to their pre-war borders.`,
            };
        case "ally-offer":
            return {
                title: "Alliance proposal",
                body: `${foe} proposes a mutual-defense pact. Neither of you will make war on the other, and an attack on one draws in the other.`,
            };
        case "ally-formed":
            return {
                title: "Alliance forged",
                body: `${foe} accepts your alliance. Your nations now stand together. An attack on either is an attack on both.`,
            };
        case "ally-refused":
            return {
                title: "Proposal declined",
                body: `${foe} declines your offer of alliance.`,
            };
        case "war-declared":
            return {
                title: "War declared",
                danger: true,
                body: `${foe} has declared war on you.`,
            };
        case "called-to-arms":
            return {
                title: "Called to arms",
                danger: true,
                body: `${foe} attacked your ally, so you are now at war with them.`,
            };
        case "refused":
        default:
            return {
                title: "Offer rejected",
                body: `${foe} refuses your peace offer. The war goes on.`,
            };
    }
}

// `pop` replaces the queue, since online offers don't use warPopups. `onDismiss` is for
// war alerts, which live in UI state and clear themselves.
export default function WarOutcomeModal({world, api, pop: popOverride, onDismiss}) {
    const pop = popOverride ?? world.warPopups?.[0];
    const isOffer = pop?.kind === "offer";
    const isAllyOffer = pop?.kind === "ally-offer";
    const dismiss = () => (onDismiss ? onDismiss() : api.dismissWarPopup(pop.id));
    const onClose = () => {
        if (!pop) return;
        if (isOffer)
            api.respondPeace(pop.foe, false); // Escape / backdrop = decline
        else if (isAllyOffer) api.respondAlliance(pop.foe, false);
        else dismiss();
    };
    const ref = useModal(onClose);
    // Pause/resume side-effect lives in the parent (GameView) so hooks here stay
    // unconditional even when `pop` is briefly undefined between renders.
    if (!pop) return null;

    const foeNation = world.nations.find((n) => n.slot === pop.foe);
    const foe = nationName(world, pop.foe);
    const {title, body, danger} = content(pop.kind, foe);

    return (
        <div
            className={overlay({placement: "center"})}
            role="dialog"
            aria-modal="true"
            aria-labelledby="db-war-title"
            ref={ref}
            tabIndex={-1}
        >
            <div
                className={cn(
                    "db-hud-panel db-edge-rule pointer-events-auto w-[min(460px,94vw)] px-6 py-[22px] text-center motion-safe:animate-[dbPop_240ms_var(--ease-out)]",
                    danger && "danger",
                )}
            >
                {foeNation?.iso && (
                    <span className="mx-auto mb-4 grid place-items-center w-[74px] h-[50px] overflow-hidden border border-line bg-sunk [&>*]:w-full [&>*]:h-full [&>*]:object-cover rounded-sm">
                        <Flag iso={foeNation.iso} className="text-[26px]" />
                    </span>
                )}
                <div id="db-war-title" className="mb-2.5 text-[22px] font-semibold leading-[1.2] tracking-[-0.01em]">
                    {title}
                </div>
                <p className="m-0 mb-5 text-sm leading-[1.5] text-dim">{body}</p>
                {isOffer || isAllyOffer ? (
                    <div className="flex gap-[10px]">
                        <button
                            className={cn(button(), "flex-1")}
                            onClick={() =>
                                isAllyOffer ? api.respondAlliance(pop.foe, false) : api.respondPeace(pop.foe, false)
                            }
                        >
                            Decline
                        </button>
                        <button
                            className={cn(button({variant: "primary"}), "flex-1")}
                            onClick={() =>
                                isAllyOffer ? api.respondAlliance(pop.foe, true) : api.respondPeace(pop.foe, true)
                            }
                        >
                            Accept
                        </button>
                    </div>
                ) : (
                    <button className={cn(button({variant: "primary"}), "w-full")} onClick={dismiss}>
                        Continue
                    </button>
                )}
            </div>
        </div>
    );
}
