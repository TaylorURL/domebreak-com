// The site's main links, shared by the header, the phone menu and the footer. Hash links, so they work
// without the app's help and open in a new tab.
export const NAV_LINKS = [
    {label: "Game", href: "#doctrine", route: "home"},
    {label: "Wiki", href: "#/wiki", route: "wiki"},
    {label: "Download", href: "#/download", route: "download"},
    {label: "Contact", href: "#/contact", route: "contact"},
];

export const LEGAL_LINKS = [
    {label: "Privacy", href: "#/privacy"},
    {label: "Terms", href: "#/terms"},
];

// The first screen's Play Free, which the header watches so a phone never shows two.
export const HERO_PLAY_ID = "hero-play";
