import {cva} from "class-variance-authority";

// Each class string is written out in full so Tailwind can find it. Hover uses
// not-disabled, since a link styled as a button is never :enabled.

export const button = cva(
    "inline-flex items-center justify-center gap-2 rounded border font-sans font-semibold whitespace-nowrap transition-[border-color,background-color,color] duration-[var(--dur-fast)] ease-out-db disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer",
    {
        variants: {
            variant: {
                default: "border-line-2 bg-transparent text-text not-disabled:hover:border-accent",
                primary:
                    "border-accent-fill bg-accent-fill text-accent-ink not-disabled:hover:border-accent-fill-hi not-disabled:hover:bg-accent-fill-hi disabled:border-line disabled:bg-btn-bg disabled:text-dim",
                ghost: "border-transparent bg-transparent text-dim not-disabled:hover:text-text",
                danger: "border-[rgba(224,87,79,0.45)] bg-transparent text-danger not-disabled:hover:border-danger not-disabled:hover:bg-[rgba(224,87,79,0.12)]",
            },
            size: {
                sm: "h-9 px-3.5 text-[13px]",
                md: "h-11 px-4 text-[14px]",
                lg: "h-12 px-6 text-[15px]",
            },
        },
        defaultVariants: {variant: "default", size: "md"},
    },
);

// A row of buttons. On phones they stack at full width so they match; on wider screens
// they sit side by side.
export const ctaRow = cva("flex flex-col gap-3 *:w-full sm:flex-row sm:flex-wrap sm:items-center sm:*:w-auto", {
    variants: {
        align: {
            start: "",
            center: "sm:justify-center",
        },
    },
    defaultVariants: {align: "start"},
});

// The label over a field.
export const label = cva("block text-[13px] font-medium text-dim");

export const chip = cva(
    "inline-flex items-center gap-2 rounded border px-2.5 py-1 font-mono text-[12px] tabular-nums",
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
export const panel = cva("relative rounded border border-line", {
    variants: {
        frame: {
            card: "bg-panel-solid",
            glass: "bg-panel-2",
            well: "bg-sunk",
        },
    },
    defaultVariants: {frame: "card"},
});

export const input = cva(
    "w-full rounded bg-sunk border border-line text-text px-4 py-3 text-[15px] font-sans placeholder:text-faint outline-none transition-[border-color] duration-[var(--dur-fast)] ease-out-db focus:border-accent",
);
