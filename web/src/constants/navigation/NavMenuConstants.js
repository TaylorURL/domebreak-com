// Shared by the desktop and mobile menus. Each item is an internal target for scrollToId
// or an external link.
export const NAV_MENUS = [
    {
        label: "Game",
        items: [
            {label: "Doctrine", desc: "What DomeBreak is", icon: "dome", target: "doctrine"},
            {label: "Briefing", desc: "Capabilities at a glance", icon: "reconsat", target: "features"},
            {label: "Unit Wiki", desc: "Every unit and building", icon: "silo", target: "wiki"},
        ],
    },
    {
        label: "Get It",
        items: [
            {label: "Play Free", desc: "Create an account and play", icon: "dome", target: "play"},
            {label: "Download", desc: "macOS + Windows installers", icon: "factory", target: "download"},
        ],
    },
];
