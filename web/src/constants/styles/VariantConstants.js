import {cva} from "class-variance-authority";

// Each class string is written out in full so Tailwind can find it. Hover uses
// not-disabled, since a link styled as a button is never :enabled.

export const button = cva(
    "inline-flex items-center justify-center gap-2 rounded-sm border font-sans font-semibold whitespace-nowrap transition-[border-color,background-color,color] duration-[var(--dur-fast)] ease-out-db disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer",
    {
        variants: {
            variant: {
                default:
                    "border-line-2 bg-transparent text-text not-disabled:hover:border-faint not-disabled:hover:bg-control",
                primary:
                    "border-accent-fill bg-accent-fill text-accent-ink not-disabled:hover:border-accent-fill-hi not-disabled:hover:bg-accent-fill-hi disabled:border-line disabled:bg-btn-bg disabled:text-dim",
                ghost: "border-transparent bg-transparent text-dim not-disabled:hover:text-text",
                danger: "border-[rgba(224,87,79,0.45)] bg-transparent text-danger not-disabled:hover:border-danger not-disabled:hover:bg-[rgba(224,87,79,0.12)]",
            },
            size: {
                sm: "h-9 px-3.5 text-[13px]",
                md: "h-11 px-5 text-[14px]",
                lg: "h-12 px-6 text-[15px]",
            },
        },
        defaultVariants: {variant: "default", size: "md"},
    },
);

// A row of buttons. On phones they stack at full width so they match; on wider screens they sit side by side.
export const ctaRow = cva("flex flex-col gap-3 *:w-full sm:flex-row sm:flex-wrap sm:items-center sm:*:w-auto", {
    variants: {
        align: {
            start: "",
            center: "sm:justify-center",
        },
    },
    defaultVariants: {align: "start"},
});

// A link in running text or under a panel.
export const textLink = cva(
    "font-semibold text-text underline decoration-line-2 decoration-1 underline-offset-4 transition-[text-decoration-color] duration-[var(--dur-fast)] ease-out-db hover:decoration-text cursor-pointer",
);

// The page's content width, the same for every band and the header.
export const container = cva("mx-auto w-full max-w-[1280px] px-5");

// The label over a field, a column or a figure.
export const label = cva("block font-display text-[14px] font-semibold text-faint");

export const chip = cva(
    "inline-flex items-center gap-2 rounded-sm border px-2.5 py-1 font-mono text-[12px] tabular-nums",
    {
        variants: {
            tone: {
                accent: "border-accent-line bg-accent-soft text-text",
                subtle: "border-line bg-transparent text-dim",
            },
        },
        defaultVariants: {tone: "accent"},
    },
);

// Panel styles for a card, a menu and an inset well, so panels are never styled by hand.
export const panel = cva("relative rounded-sm border border-line", {
    variants: {
        frame: {
            card: "bg-panel-solid",
            glass: "bg-panel-solid",
            well: "bg-sunk",
        },
    },
    defaultVariants: {frame: "card"},
});

export const input = cva(
    "w-full rounded-sm bg-sunk border border-line-2 text-text px-4 py-3 text-[16px] font-sans placeholder:text-faint outline-none transition-[border-color] duration-[var(--dur-fast)] ease-out-db focus:border-accent",
);
