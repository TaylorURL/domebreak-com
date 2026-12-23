import {ArrowRight} from "lucide-react";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {container} from "../../constants/styles/VariantConstants.js";
import {MATCH_FACTS, MATCH_SCREENS} from "../../constants/landing/MatchConstants.js";

function Screen({screen, sizes, className}) {
    const {name, widths, width, height, phone, caption, alt} = screen;
    return (
        <figure className={className}>
            <picture>
                <source
                    media="(max-width: 639px)"
                    srcSet={`/shots/${name}-phone.webp`}
                    width={phone.width}
                    height={phone.height}
                />
                <img
                    src={`/shots/${name}-${widths[0]}w.webp`}
                    srcSet={widths.map((w) => `/shots/${name}-${w}w.webp ${w}w`).join(", ")}
                    sizes={sizes}
                    width={width}
                    height={height}
                    alt={alt}
                    loading="lazy"
                    decoding="async"
                    className="h-auto w-full rounded-lg border border-line"
                />
            </picture>
            <figcaption className="mt-3 text-[15px] leading-[1.5] text-dim">{caption}</figcaption>
        </figure>
    );
}

export default function MatchSection() {
    const [command, plan] = MATCH_SCREENS;
    return (
        <section id="features" className="scroll-mt-16 border-t border-line">
            <div className={cn(container(), "py-20 md:py-32")}>
                <h2 className="max-w-[640px] text-[clamp(1.75rem,3.3vw,3rem)] leading-[1.08] font-semibold tracking-[-0.02em] text-balance">
                    How a match works
                </h2>
                <Screen screen={command} sizes="(min-width: 1304px) 1240px, 92vw" className="mt-10 md:mt-14" />
                <div className="mt-14 grid gap-12 md:mt-20 md:grid-cols-12 md:gap-8">
                    <Screen screen={plan} sizes="(min-width: 768px) 56vw, 92vw" className="md:col-span-7" />
                    <div className="md:col-span-5 lg:col-span-4 lg:col-start-9">
                        <dl>
                            {MATCH_FACTS.map(({term, detail}) => (
                                <div key={term} className="border-t border-line py-4">
                                    <dt className="text-[16px] font-semibold">{term}</dt>
                                    <dd className="mt-1 text-[15px] leading-[1.5] text-dim">{detail}</dd>
                                </div>
                            ))}
                        </dl>
                        <a
                            href="#/wiki"
                            className="group flex min-h-12 items-center justify-between border-y border-line text-[16px] font-semibold transition-colors hover:border-line-2"
                        >
                            Every Unit in the Wiki
                            <ArrowRight
                                size={18}
                                className="text-accent transition-transform duration-200 group-hover:translate-x-1"
                            />
                        </a>
                    </div>
                </div>
            </div>
        </section>
    );
}
