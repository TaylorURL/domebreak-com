// The room the desktop window's own buttons need, in pixels. Zero in a browser and in full screen, where the
// OS hides them. electron/main.cjs places the buttons.
import {useEffect, useState} from "react";

const SHELL = typeof window === "undefined" ? null : (window.dbShell?.platform ?? null);
const INSETS = {darwin: {left: 80, right: 0}, win32: {left: 0, right: 140}};
const NONE = {left: 0, right: 0};

export function useWindowInsets() {
    const [full, setFull] = useState(false);
    useEffect(() => {
        const shell = window.dbShell;
        if (!shell?.onFullScreen) return;
        let live = true;
        shell.isFullScreen().then((v) => live && setFull(!!v));
        const off = shell.onFullScreen((v) => setFull(!!v));
        return () => {
            live = false;
            off();
        };
    }, []);
    return full ? NONE : INSETS[SHELL] || NONE;
}
