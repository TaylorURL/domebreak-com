import {cva} from "class-variance-authority";
// The .db-card surface rule lives in src/styles/menus.css, which src/styles/index.css
// imports, so it is globally present; no per-module CSS import here.

/**
 * Shared styles, each a `cva()` call: black and white, one blue button per screen, red only for delete.
 * Class names are written out in full so Tailwind can find them. Use: `className={button({variant: "primary"})}`.
 */

/**
 * The button. Hover uses `not-disabled:`, not `enabled:`, so links styled as buttons get it too.
 */
export const button = cva(
    "inline-flex items-center justify-center gap-2 min-h-8 px-[14px] py-[6px] rounded-none border text-[12.5px] font-semibold leading-[1.4] whitespace-nowrap transition-[border-color,background-color,color] duration-[var(--dur-fast)] ease-out-db disabled:opacity-50 disabled:cursor-not-allowed",
    {
        variants: {
            variant: {
                default: "bg-transparent border-line-2 text-text not-disabled:hover:border-text",
                primary:
                    "bg-accent-fill border-accent-fill text-accent-ink not-disabled:hover:bg-accent-fill-hi not-disabled:hover:border-accent-fill-hi disabled:bg-btn-bg disabled:border-line-2 disabled:text-dim [--db-ring:var(--accent-ink)]",
                ghost: "bg-transparent border-transparent text-dim not-disabled:hover:text-text",
                danger: "bg-transparent border-danger text-danger not-disabled:hover:bg-[rgba(224,87,79,0.12)]",
            },
        },
        defaultVariants: {variant: "default"},
    },
);

/** The button at the size a card's inline controls take. */
export const miniButton = cva(
    "inline-flex items-center justify-center gap-1.5 rounded-none border px-[10px] py-1 text-[11px] font-semibold leading-[1.5] transition-[border-color,background-color,color] duration-[var(--dur-fast)] ease-out-db disabled:opacity-40 disabled:cursor-not-allowed",
    {
        variants: {
            danger: {
                true: "bg-transparent border-danger text-danger not-disabled:hover:bg-[rgba(224,87,79,0.12)]",
                false: "bg-transparent border-line-2 text-text not-disabled:hover:border-text",
            },
        },
        defaultVariants: {danger: false},
    },
);

/** A square control holding one glyph. */
export const iconButton = cva(
    "grid place-items-center w-[38px] h-[38px] rounded-none border border-line-2 bg-panel text-text text-[17px] backdrop-blur-[8px] transition-[border-color,color] duration-[var(--dur-fast)] ease-out-db hover:border-text",
);

/*
 * The box for hover popups on the map and the status bar. Callers add position and size with cn().
 */
export const popoverCard = cva(
    "db-hud-panel relative pointer-events-none motion-safe:animate-[dbPop_110ms_var(--ease-out)]",
);

/**
 * Buttons at menu size. `section` is a plain heading, kept here because it always sits with menu buttons.
 */
export const menuButton = cva(
    "block text-center rounded-none border px-[18px] py-[12px] text-[13px] font-semibold leading-[1.4] transition-[border-color,background-color,color] duration-[var(--dur-fast)] ease-out-db disabled:opacity-50 disabled:cursor-not-allowed",
    {
        variants: {
            variant: {
                default: "bg-transparent border-line-2 text-text not-disabled:hover:border-text",
                primary:
                    "bg-accent-fill border-accent-fill text-accent-ink not-disabled:hover:bg-accent-fill-hi not-disabled:hover:border-accent-fill-hi disabled:bg-btn-bg disabled:border-line-2 disabled:text-dim [--db-ring:var(--accent-ink)]",
                back: "bg-transparent border-transparent text-dim mt-1 not-disabled:hover:text-text",
                danger: "bg-transparent border-danger text-danger not-disabled:hover:bg-[rgba(224,87,79,0.12)]",
                section:
                    "border-0 border-b border-line text-[11px] font-medium text-faint text-left px-0.5 pt-0 pb-1.5 mb-0.5",
            },
        },
        defaultVariants: {variant: "default"},
    },
);

/**
 * A row of choices in one box, the chosen one blue. `segment` is the box; `segmentItem` is each choice.
 */
export const segment = cva("inline-flex border border-line-2 rounded-none");

export const segmentItem = cva(
    "grid place-items-center h-7 px-[10px] border-r border-line last:border-r-0 font-mono text-[12px] font-semibold transition-[background-color,color] duration-[var(--dur-fast)] ease-out-db",
    {
        variants: {
            on: {
                true: "bg-accent-fill text-accent-ink",
                false: "bg-transparent text-dim hover:text-text",
            },
        },
        defaultVariants: {on: false},
    },
);

/** A small state label: a count, a tag, a mode. */
export const chip = cva("inline-flex items-center gap-1.5 rounded-none border px-3 py-[5px] text-[11px] font-medium", {
    variants: {
        subtle: {
            true: "border-line text-dim bg-transparent",
            false: "border-line-2 text-text bg-accent-soft",
        },
    },
    defaultVariants: {subtle: false},
});

/**
 * A dialog box. The `db-card` class gets its glass look from styles/menus.css.
 */
export const card = cva(
    "db-card relative pointer-events-auto text-text border border-line rounded-none p-[26px] w-[min(560px,94vw)] motion-safe:animate-[dbPop_180ms_var(--ease-out)]",
    {
        variants: {
            size: {
                default: "",
                wide: "wide w-[min(460px,94vw)] text-center",
                build: "build w-[min(720px,96vw)]",
                result: "result w-[min(720px,96vw)]",
            },
        },
        defaultVariants: {size: "default"},
    },
);

// `fixed` so a dialog opened inside MeBadge still covers the whole screen; z-40 puts it above menus, badge
// and HUD (z-30 and below). no-drag stops the status bar's drag area from blocking clicks on the dialog.
export const overlay = cva(
    "fixed inset-0 z-40 flex pointer-events-none [-webkit-app-region:no-drag] before:content-[''] before:absolute before:inset-0 before:-z-1 before:bg-[rgba(0,0,0,0.66)] before:pointer-events-none",
    {
        variants: {
            placement: {
                none: "",
                center: "items-center justify-center",
                bottom: "items-end justify-center px-4 pb-[30px]",
            },
        },
        defaultVariants: {placement: "none"},
    },
);

/** A text field: sunk ground, hairline box, square corners. */
export const input = cva(
    "w-full bg-sunk border border-line text-text rounded-none px-[14px] py-3 text-[14px] outline-none placeholder:text-faint transition-[border-color] duration-150 ease-out-db focus:border-accent",
    {
        variants: {
            mono: {
                true: "font-mono text-xl tracking-[6px] text-center uppercase",
                false: "",
            },
        },
        defaultVariants: {mono: false},
    },
);

/** The label over a field. */
export const label = cva("block text-[11px] font-medium text-faint mb-[7px]");

/** The sentence under a heading. */
export const sub = cva("text-dim m-0 mb-5 text-sm leading-[1.5]");

/**
 * A row of controls under a field. Add `flex-1` to the child that should stretch.
 */
export const row = cva("flex gap-[10px] mt-4");

/** A name tag beside a player. */
export const badge = cva(
    "inline-block text-[11px] font-medium text-dim px-[10px] py-1 border border-line rounded-none",
    {
        variants: {
            you: {
                true: "you text-text border-line-2 bg-accent-soft",
                false: "",
            },
        },
        defaultVariants: {you: false},
    },
);

/* Menu chrome, shared across the centered menu screens (Lobby, Searching, ...). */

/** Full-viewport centered overlay that hosts a menu card. */
export const menuScreen = cva("absolute inset-0 z-10 grid place-items-center overflow-auto p-6");

/**
 * The ground behind a menu card: a black vignette over a faint 96px grid, the
 * same rule spacing the map draws at.
 */
export const menuBg = cva(
    "absolute inset-0 -z-10 bg-[radial-gradient(ellipse_130%_95%_at_50%_42%,transparent_45%,rgba(0,0,0,0.85)_100%)] after:content-[''] after:absolute after:inset-0 after:-z-1 after:opacity-40 after:bg-[linear-gradient(var(--hair)_1px,transparent_1px),linear-gradient(90deg,var(--hair)_1px,transparent_1px)] after:[background-size:96px_96px]",
);

/**
 * The menu card itself: the `--panel-2` surface a standalone screen sits on,
 * one hairline, square corners. `relative` is what the entrance animates over.
 */
export const menuInner = cva(
    "relative text-center motion-safe:animate-[dbRowIn_400ms_var(--ease-out)_both] pt-[34px] px-[46px] pb-[26px] border border-line bg-panel-2 [backdrop-filter:blur(10px)]",
);

/**
 * The title of a menu screen, or of a dialog with `sm`. Code finds headings by the `db-menu-title` class.
 */
export const menuTitle = cva("db-menu-title m-0 font-semibold text-text tracking-[-0.01em]", {
    variants: {
        sm: {
            true: "text-[24px] leading-8",
            false: "text-[34px] leading-10",
        },
    },
    defaultVariants: {sm: false},
});
