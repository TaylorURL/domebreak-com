import {useCallback, useState} from "react";

// An open/closed flag with show, hide and toggle callbacks that keep their identity between renders.
export function useDisclosure(initial = false) {
    const [open, setOpen] = useState(initial);
    const show = useCallback(() => setOpen(true), []);
    const hide = useCallback(() => setOpen(false), []);
    const toggle = useCallback(() => setOpen((v) => !v), []);
    return {open, show, hide, toggle, set: setOpen};
}
