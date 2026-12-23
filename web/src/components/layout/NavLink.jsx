import {scrollToId} from "../../utils/navigation/NavigationUtility.js";

// A real link, so it can be opened in a new tab; a plain click goes through the site's own scrolling.
export default function NavLink({link, onDone, className, current, children}) {
    return (
        <a
            href={link.href}
            aria-current={current ? "page" : undefined}
            onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                onDone?.();
                if (!link.target) return;
                event.preventDefault();
                scrollToId(link.target);
            }}
            className={className}
        >
            {children ?? link.label}
        </a>
    );
}
