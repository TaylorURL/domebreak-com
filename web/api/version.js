// The commit this build came from. Never cached. Uses globalThis because the linter only
// knows browser globals and this file runs on the server.
export default function handler(request, response) {
    const build = globalThis.process?.env?.VERCEL_GIT_COMMIT_SHA || "dev";
    response.setHeader("Cache-Control", "no-store, max-age=0");
    response.status(200).json({build});
}
