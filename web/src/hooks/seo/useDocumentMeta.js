import {useEffect} from "react";
import {ROUTES} from "../../constants/seo/SEOConstants.js";
import {abs, breadcrumbLd} from "../../utils/seo/SEOUtility.js";

// Updates the tags index.html already has instead of adding new ones, since duplicate tags
// would show search engines the home page's details.
function upsert(selector, make, attrs) {
    let el = document.head.querySelector(selector);
    if (!el) {
        el = make();
        document.head.appendChild(el);
    }
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
}

function setMeta(key, attr, content) {
    upsert(`meta[${attr}="${key}"]`, () => document.createElement("meta"), {[attr]: key, content});
}

// The breadcrumb island is the one tag that belongs to the route rather than to
// the document, so it is tagged and replaced wholesale on every route change.
const CRUMB = "data-breadcrumb";

// Sets one page's title, description, share tags and indexing, plus breadcrumbs below home.
export default function useDocumentMeta(routeKey) {
    useEffect(() => {
        const route = ROUTES[routeKey] || ROUTES.home;
        const url = abs(route.path);

        document.title = route.title;
        setMeta("description", "name", route.description);
        setMeta("robots", "name", route.noindex ? "noindex, follow" : "index, follow, max-image-preview:large");
        upsert('link[rel="canonical"]', () => document.createElement("link"), {rel: "canonical", href: url});

        setMeta("og:url", "property", url);
        setMeta("og:title", "property", route.title);
        setMeta("og:description", "property", route.description);
        setMeta("twitter:title", "name", route.title);
        setMeta("twitter:description", "name", route.description);

        const old = document.head.querySelector(`script[${CRUMB}]`);
        if (old) old.remove();
        const crumbs = breadcrumbLd(route.trail);
        if (crumbs) {
            const script = document.createElement("script");
            script.type = "application/ld+json";
            script.setAttribute(CRUMB, "");
            script.textContent = JSON.stringify(crumbs);
            document.head.appendChild(script);
        }
    }, [routeKey]);
}
