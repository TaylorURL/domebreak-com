// `include` lists the units each section shows, in order. Units listed nowhere are
// hidden on purpose, since players can't get them yet.
export const CATEGORIES = [
    {
        id: "defense",
        label: "Missile Defense",
        blurb: "Interceptors, mobile and close-in guns, area defense, and directed energy: the layered shield.",
        include: ["battery", "mshorad", "cram", "patriot", "aegis", "thaad", "laser"],
    },
    {
        id: "offense",
        label: "Strike & Offense",
        blurb: "Ballistic missiles, hypersonics, and orbital bombardment.",
        include: ["launcher", "silo", "hypersonicbty", "orbitalstrike"],
    },
    {
        id: "sensors",
        label: "Sensors & Warning",
        blurb: "Radars and satellites that build the picture.",
        include: ["radar", "oth", "reconsat"],
    },
    {
        id: "naval",
        label: "Naval",
        blurb: "Surface fleet, amphibs, and the submarine leg of the triad.",
        include: ["cruiser", "destroyer", "battleship", "carrier", "amphib", "sub-ssn", "sub-ssbn"],
    },
    {
        id: "air",
        label: "Air Wing",
        blurb: "Fixed-wing and rotary aircraft flown from carriers, airstrips, and army bases.",
        include: [
            "interceptor",
            "multirole",
            "strikefighter",
            "carrierfighter",
            "attack",
            "bomber",
            "awacs",
            "transport",
            "helo",
            "transporthelo",
        ],
    },
    {
        id: "ground",
        label: "Ground Forces",
        blurb: "Infantry, armor, and artillery that seize and hold ground.",
        include: ["infantry", "tank", "artillery"],
    },
    {
        id: "command",
        label: "Command & Bases",
        blurb: "The buildings that anchor the war effort.",
        include: ["airstrip", "armybase", "bunker", "spacehq"],
    },
    {
        id: "industry",
        label: "Industry",
        blurb: "Non-combat economy. Every silo is paid for.",
        include: ["factory", "port", "refinery", "techpark"],
    },
];
