// The server's copy of loadGameData in NewGame.js: the same JSON, read from disk instead of fetched.
// The deploy ships public/data next to server/, so paths start from the folder above server/.
import {readFileSync} from "fs";
import {dirname, join} from "path";
import {fileURLToPath} from "url";

const here = dirname(fileURLToPath(import.meta.url));

// A missing file returns the fallback. city-region.json is usually missing on the server, so captures group
// by state name, the same as on a client whose fetch failed.
function readJson(root, rel, fallback = null) {
    try {
        return JSON.parse(readFileSync(join(root, rel), "utf8"));
    } catch {
        return fallback;
    }
}

let _data = null;

export function gameData() {
    if (_data) return _data;
    const root = join(here, "../../..");
    _data = {
        cities: readJson(root, "public/data/cities.json"),
        countries: readJson(root, "public/data/countries.json"),
        // city -> GID_1 province, so buildSetup stamps each city's region and the
        // server flips whole provinces exactly as the client does.
        cityRegion: readJson(root, "public/assets/city-region.json"),
    };
    return _data;
}
