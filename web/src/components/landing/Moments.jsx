import {container} from "../../constants/styles/VariantConstants.js";
import {MOMENTS} from "../../constants/landing/MomentConstants.js";
import GlobePicture from "./GlobePicture.jsx";

// One war told in five full-width pictures. The words sit on the picture where there is room, and under
// it on upright screens.
export default function Moments() {
    return (
        <div>
            {MOMENTS.map(({name, title, body, alt}) => (
                <article key={name} className="db-moment relative border-t border-line">
                    <div className="db-moment-frame overflow-hidden">
                        <GlobePicture name={name} alt={alt} width={1440} height={720} className="db-moment-picture" />
                    </div>
                    <div className="db-moment-words">
                        <div className={container()}>
                            <h3 className="text-[clamp(1.75rem,3.1vw,2.75rem)] leading-[1.08] font-semibold tracking-[-0.02em]">
                                {title}
                            </h3>
                            <p className="mt-3 max-w-[440px] text-[17px] leading-[1.55] text-pretty text-soft">
                                {body}
                            </p>
                        </div>
                    </div>
                </article>
            ))}
        </div>
    );
}
