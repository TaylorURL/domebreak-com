import {readdirSync, readFileSync, statSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {describe, expect, it} from "vitest";

// No UI file may import something under a built-in's name. `import Map from ...` once hid the real Map,
// so `new Map()` threw and the map never loaded, and no linter or build step caught it.
const RESERVED = [
    "Map",
    "Set",
    "WeakMap",
    "WeakSet",
    "Promise",
    "Date",
    "Error",
    "Event",
    "Image",
    "Request",
    "Response",
    "URL",
    "Worker",
];

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const ROOTS = ["src", "web/src"];

function sourceFiles(dir, out = []) {
    for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) sourceFiles(path, out);
        else if (/\.jsx?$/.test(entry)) out.push(path);
    }
    return out;
}

// Every binding an import statement introduces: the default, the namespace, and
// each named specifier under the name it lands as.
function importedNames(source) {
    const names = [];
    for (const match of source.matchAll(/^import\s+([^;'"]+?)\s+from\s*["'][^"']+["']/gm)) {
        const clause = match[1];
        const braces = clause.match(/\{([^}]*)\}/);
        const outside = clause.replace(/\{[^}]*\}/, "");
        for (const part of outside.split(",")) {
            const name = part.replace(/^\s*\*\s*as\s*/, "").trim();
            if (name) names.push(name);
        }
        if (braces) {
            for (const part of braces[1].split(",")) {
                const name = part.includes(" as ") ? part.split(" as ")[1] : part;
                if (name.trim()) names.push(name.trim());
            }
        }
    }
    return names;
}

describe("imports never shadow a built-in global", () => {
    for (const root of ROOTS) {
        for (const file of sourceFiles(join(ROOT, root))) {
            const relative = file.slice(ROOT.length);
            it(`test_${relative.replace(/[^a-z0-9]+/gi, "_")}`, () => {
                const shadowed = importedNames(readFileSync(file, "utf8")).filter((name) => RESERVED.includes(name));
                expect(shadowed).toEqual([]);
            });
        }
    }
});
