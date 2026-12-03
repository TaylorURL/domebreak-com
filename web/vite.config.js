import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

// `@game` points at the game's source, so the hero reuses the game's real code. No version
// is built in; useReleaseVersion.js reads the released one at runtime.
export default defineConfig({
    plugins: [react(), tailwindcss()],
    // maplibre-gl uses BigInt, which esbuild can't convert to es2017. It's only in the
    // lazy-loaded hero chunk, so old browsers just skip the globe.
    esbuild: {supported: {bigint: true}},
    resolve: {
        alias: {"@game": resolve(here, "../src")},
        // Vercel installs only web's packages, so game code must use these copies; it also
        // keeps one React. Keep this list in step with the packages src/ imports.
        dedupe: [
            "react",
            "react-dom",
            "react/jsx-runtime",
            "react/jsx-dev-runtime",
            "react-map-gl",
            "maplibre-gl",
            "pmtiles",
            "clsx",
            "tailwind-merge",
            "class-variance-authority",
            "lucide-react",
            "@supabase/supabase-js",
        ],
    },
    server: {
        port: 5180,
        strictPort: false,
        fs: {allow: [resolve(here, ".."), here]},
        // Stand in for the production rewrite (vercel.json) so the version the
        // pages render in dev is the released one, same as live.
        proxy: {
            "/version.json": {
                target: "https://download.domebreak.com",
                changeOrigin: true,
                rewrite: () => "/latest.json",
            },
        },
    },
    // es2017, because newer syntax like `?.` breaks the whole site on older Android
    // browsers. Every browser that can load modules understands es2017.
    build: {
        target: "es2017",
        rollupOptions: {
            output: {
                // React and motion get their own file, so returning visitors keep them
                // cached when only the site's code changes.
                manualChunks(id) {
                    if (!id.includes("node_modules")) return;
                    if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return "react";
                    if (/[\\/]node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/.test(id))
                        return "motion";
                },
            },
        },
    },
});
