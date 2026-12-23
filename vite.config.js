import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import {readFileSync} from "node:fs";

const {version} = JSON.parse(readFileSync(new URL("./package.json", import.meta.url)));

export default defineConfig({
    plugins: [react(), tailwindcss()],
    server: {port: 5173},
    build: {target: "es2022", chunkSizeWarningLimit: 1500},
    // The version shown in the menu and compared between players when they join a match.
    define: {__APP_VERSION__: JSON.stringify(version)},
});
