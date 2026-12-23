// The body of the command column while one of its tabs is open.
export default function Drawer({label, children}) {
    return (
        <div
            className="flex-1 min-h-0 flex flex-col motion-safe:animate-[dbRowIn_160ms_var(--ease-out)]"
            role="region"
            aria-label={label}
        >
            {children}
        </div>
    );
}
