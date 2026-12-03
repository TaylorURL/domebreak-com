import {useRef} from "react";

// A ref holding the latest value, so effects read live inputs without re-running. It is written during
// render on purpose; eslint.config.js turns the react-hooks/refs rule off for src.
export function useLatestRef(value) {
    const ref = useRef(value);
    ref.current = value;
    return ref;
}
