// Puts the home page's HTML and CSS into the built file, so it shows before the JS loads.
// React replaces it rather than hydrating, so nothing can mismatch.
import {readFile, rm, writeFile} from "node:fs/promises";
import {dirname, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

// The production renderer, not the development one: this markup ships.
process.env.NODE_ENV = "production";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const dist = resolve(root, "dist");
const doc = resolve(dist, "index.html");
const bundle = resolve(root, ".prerender/EntryServer.js");

// index.html carries the slot, so the shape of the document stays readable in
// the file a person edits rather than being inferred by a regular expression.
const SLOT = "<!--prerender-->";

// Text from the middle and the end of the page. Checking for both catches a render that
// only returned the empty loading fallback.
const PROOF = ['id="doctrine"', "data-taylorurl-bar"];

const {render} = await import(pathToFileURL(bundle).href);
const markup = render();

for (const proof of PROOF) {
    if (markup.includes(proof)) continue;
    throw new Error(`The prerendered landing page is missing ${proof}; it did not render in full.`);
}

const html = await readFile(doc, "utf8");
if (!html.includes(SLOT)) throw new Error(`index.html no longer carries the ${SLOT} slot.`);

// display:contents keeps the layout the same as React's. index.html removes this wrapper
// on pages other than home.
let out = html.replace(SLOT, `<div data-prerendered style="display:contents">${markup}</div>`);

// Inlines the whole stylesheet so the page can draw at once. A partial "critical" set
// risks a flash of wrong layout; the cost is the CSS isn't cached separately.
const link = /<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"[^>]*>/.exec(out);
if (!link) throw new Error("index.html has no built stylesheet to inline.");
const css = await readFile(resolve(dist, link[1]), "utf8");
out = out.replace(link[0], `<style>${css}</style>`);
await rm(resolve(dist, link[1]), {force: true});

await writeFile(doc, out);
await rm(resolve(root, ".prerender"), {recursive: true, force: true});

console.log(`prerendered the landing page and inlined ${link[1]} into dist/index.html`);
