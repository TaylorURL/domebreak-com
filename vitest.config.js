import {defineConfig} from "vitest/config";

// Suites sit in __tests__ beside their subject and run in Node; JSX uses the automatic runtime.
export default defineConfig({
    esbuild: {jsx: "automatic"},
    test: {
        include: ["**/__tests__/**/*.test.js"],
        exclude: ["**/node_modules/**", "**/dist/**", "web/.prerender/**"],
        environment: "node",
    },
});
