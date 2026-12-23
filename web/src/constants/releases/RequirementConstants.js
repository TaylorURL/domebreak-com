// What a visitor needs, stated before anything asks for an account. The oldest macOS comes from
// the Electron release the game is built on.
export const OLDEST_MACOS = "macOS 13 or later";
export const OLDEST_WINDOWS = "Windows 10 or later";

// Each system's own needs, and the installers it has.
export const SYSTEMS = [
    {name: "Mac", needs: OLDEST_MACOS, installers: "Installers for Apple Silicon and Intel"},
    {name: "Windows", needs: OLDEST_WINDOWS, installers: "Installers for 64-bit PCs and Windows on ARM"},
];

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
