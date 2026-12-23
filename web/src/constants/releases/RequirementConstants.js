// What a visitor needs, stated before anything asks for an account. The oldest macOS comes from
// the Electron release the game is built on.
export const OLDEST_MACOS = "macOS 13 or later";
export const OLDEST_WINDOWS = "Windows 10 or later";

export const REQUIREMENTS = [
    ["Mac", OLDEST_MACOS, "Apple Silicon or Intel"],
    ["Windows", OLDEST_WINDOWS, "64-bit or ARM"],
    ["Price", "Free", "No purchase and no paywall"],
    ["Account", "Free, one for the game and this site", "The game asks you to sign in when it opens"],
    [
        "First Launch",
        "Your computer asks you to confirm once",
        "DomeBreak isn't code-signed, so Mac and Windows both warn about it",
    ],
];
