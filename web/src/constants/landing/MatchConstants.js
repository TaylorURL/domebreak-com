// The rules of a match, as the list under the game's screen shows them.
export const MATCH_FACTS = [
    {term: "Rivals", detail: "Up to 11 in a match. The rest of the world stays neutral."},
    {term: "Objectives", detail: "Six, from Establish Command to Strike Force, walk you through your first defense."},
    {term: "Winning", detail: "Be the last power standing, or hold half of the world's surviving population."},
    {term: "Clock", detail: "Real time. In solo play you can pause it or run it from 0.5x to 10x."},
    {term: "Online", detail: "Peer to peer, hosted by one of the players, with a lobby, parties and friends."},
];

// The game's own screens. Each file comes in 900 and 1600 px and at full size.
export const MATCH_SCREENS = [
    {
        name: "wartime-command",
        width: 2600,
        height: 1626,
        caption: "Your nation, its economy and what is inbound, on one map.",
        alt: "The game's command screen at war: a missile inbound on New England, war alerts, and the status strip with points, GDP and stability",
    },
    {
        name: "battle-plan",
        width: 2600,
        height: 1626,
        caption: "Pick launchers and targets, then commit the strike.",
        alt: "The game's Plan panel, with a missile silo chosen as the attacker and three target nations listed",
    },
];
