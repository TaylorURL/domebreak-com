import {SITE_URL} from "../../constants/seo/SEOConstants.js";

export const abs = (path) => new URL(path, SITE_URL).href;

// BreadcrumbList turns the URL line of a result into a readable path, so it is
// emitted wherever a route sits below the home page.
export function breadcrumbLd(trail) {
    if (!trail.length) return null;
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
            {"@type": "ListItem", position: 1, name: "Home", item: abs("/")},
            ...trail.map((step, i) => ({
                "@type": "ListItem",
                position: i + 2,
                name: step.name,
                item: abs(step.path),
            })),
        ],
    };
}
