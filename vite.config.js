import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import {readFileSync} from "node:fs";

const {version} = JSON.parse(readFileSync(new URL("./package.json", import.meta.url)));

export default defineConfig({
    plugins: [react(), tailwindcss()],
    server: {port: 5173},
    build: {target: "es2022", chunkSizeWarningLimit: 1500},
    // The version shown in the menu and sent to the match server for its version check.
    define: {__APP_VERSION__: JSON.stringify(version)},
});
