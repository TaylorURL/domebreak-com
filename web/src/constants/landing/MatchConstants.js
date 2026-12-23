// The rules of a match, as the list under the game's screen shows them.
export const MATCH_FACTS = [
    {term: "Neutrals", detail: "Nations outside the match never build or fight, but their cities can be taken."},
    {term: "Warheads", detail: "Six, from conventional and cluster to hypersonic and thermonuclear."},
    {term: "Objectives", detail: "Six, from Establish Command to Strike Force, walk you through your first defense."},
    {term: "Winning", detail: "Be the last power standing, or hold half of the world's surviving population."},
    {term: "Clock", detail: "Real time. In solo play you can pause it or run it from 0.5x to 10x."},
    {term: "Online", detail: "Peer to peer, hosted by one of the players, with a lobby, parties and friends."},
];

// The game's own screens. `widths` are the sizes on disk, and phones get a crop of their own.
export const MATCH_SCREENS = [
    {
        name: "command-screen",
        widths: [900, 1600, 2600],
        width: 2600,
        height: 1625,
        phone: {width: 800, height: 968},
        caption: "Your nation, its economy and what is inbound, on one map.",
        alt: "The game's command screen at war with Russia: a red missile over Labrador, an interceptor climbing to meet it, and the status bar with points, GDP and stability",
    },
    {
        name: "plan-panel",
        widths: [680, 1360],
        width: 1360,
        height: 1416,
        phone: {width: 860, height: 1040},
        caption: "Pick launchers and targets, then arm the plan.",
        alt: "The game's Plan panel over the map, with the missile silos chosen as attackers and Russia as the target",
    },
];
