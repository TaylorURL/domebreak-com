import {useHashRoute, isHomeRoute} from "../../hooks/routing/useHashRoute.js";

// One link to a page. It marks the page the visitor is on, and going to the page they are
// already on takes them to its top.
export default function NavLink({link, className, onClick}) {
    const [hash] = useHashRoute();
    const current = link.route === "home" ? isHomeRoute(hash) : hash.startsWith(link.href);
    return (
        <a
            href={link.href}
            aria-current={current ? "page" : undefined}
            onClick={() => {
                onClick?.();
                window.scrollTo({top: 0, behavior: current ? "smooth" : "auto"});
            }}
            className={className}
        >
            {link.label}
        </a>
    );
}
