// The window has no title bar (electron/main.cjs), so this strip lets the player drag it. Its 34px height
// must match the title bar sizes in electron/main.cjs and the top gap of anything pinned to the top.
export default function TitleBarDrag() {
    return <div className="fixed top-0 left-0 right-0 h-[34px] z-[35] [-webkit-app-region:drag]" aria-hidden="true" />;
}
