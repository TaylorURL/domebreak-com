const {execFileSync} = require("node:child_process");
const path = require("node:path");

// With no Developer ID, electron-builder leaves a seal that no longer matches, and macOS calls a
// downloaded copy damaged. Re-signing ad-hoc fixes that; a Developer ID, once set, signs after this.
exports.default = async function afterPack(context) {
    if (context.electronPlatformName !== "darwin") return;
    const appPath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
    execFileSync("codesign", ["--force", "--deep", "--sign", "-", appPath], {stdio: "inherit"});
};
