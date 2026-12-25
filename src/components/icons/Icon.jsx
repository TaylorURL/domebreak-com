import {ICON_GLYPHS} from "../../constants/icons/IconGlyphConstants.jsx";
import {cn} from "../../utils/styles/ClassNameUtility.js";

// Interface icons, drawn on a 24-unit grid with 1.5px round lines (S) in currentColor.
// Unit icons are separate, in /public/icons through <UnitIcon>.

const S = {fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round"};

// Other names for the same drawing, so both spellings in use get the same icon.
const ALIASES = {
    cities: "city",
    countries: "map",
    borders: "border",
    defense: "range",
    pop: "heat",
    industry: "factory",
    diplomacy: "flag",
    "air-defence": "air-defense",
};

const ICONS = {...ICON_GLYPHS};
for (const [name, source] of Object.entries(ALIASES)) ICONS[name] = ICON_GLYPHS[source];

// One inline SVG per name. `size` sets both axes; colour follows currentColor so
// callers tint with text-* utilities exactly like the rest of the HUD.
export default function Icon({name, size = 16, className = "", strokeWidth, title, style}) {
    const glyph = ICONS[name];
    if (!glyph) return null;
    return (
        <svg
            viewBox="0 0 24 24"
            width={size}
            height={size}
            style={style}
            className={cn("inline-block flex-none align-middle", className)}
            {...S}
            strokeWidth={strokeWidth ?? S.strokeWidth}
            role={title ? "img" : undefined}
            aria-hidden={title ? undefined : "true"}
            aria-label={title}
        >
            {glyph}
        </svg>
    );
}
