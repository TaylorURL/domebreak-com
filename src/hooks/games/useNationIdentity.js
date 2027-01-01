// How each nation and its units read to the player: standing, map color and names.
import {useCallback} from "react";
import {armamentOf, unitLabel} from "../../models/worlds/World.js";

export function useNationIdentity({w, mySlot, myNation}) {
    // useCallback keeps these stable for memoized children. The world is changed in place,
    // so each call still reads current relations and names.
    const relation = useCallback(
        (slot) => {
            const r = myNation?.relations[slot];
            return r === "war" ? "war" : r === "ally" ? "ally" : "peace";
        },
        [myNation],
    );
    // Tactical allegiance color for anything drawn on the map: the player = white,
    // hostile (at war) = red, allied = blue, everyone else = neutral grey.
    const teamColor = useCallback(
        (slot) =>
            slot === mySlot
                ? "#ffffff"
                : relation(slot) === "war"
                  ? "#e0574f"
                  : relation(slot) === "ally"
                    ? "#5fa8ff"
                    : "#8a8a8a",
        [mySlot, relation],
    );
    // A transport is blue while it carries leaders and dim grey when empty, so the player
    // can see which planes move command. Its escorts are one step below white.
    const unitColor = useCallback(
        (u) => {
            if (u.slot !== mySlot) return teamColor(u.slot);
            if (u.mission?.role === "leadershipFerry") return u.mission.cargo > 0 ? "#5fa8ff" : "#8a8a8a";
            if (u.mission?.role === "leadershipEscort") return "#c8c8c8";
            return teamColor(u.slot);
        },
        [mySlot, teamColor],
    );
    const nationName = useCallback((slot) => w.nations.find((n) => n.slot === slot)?.name || `Nation ${slot}`, [w]);
    const labelOf = useCallback((type, slot) => unitLabel(type, w.nations.find((n) => n.slot === slot)?.iso), [w]);
    const armOf = useCallback((type, slot) => armamentOf(type, w.nations.find((n) => n.slot === slot)?.iso), [w]);

    return {relation, teamColor, unitColor, nationName, labelOf, armOf};
}
