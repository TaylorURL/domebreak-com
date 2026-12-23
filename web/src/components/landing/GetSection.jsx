import PlayCTA from "./PlayCTA.jsx";
import {REQUIREMENTS} from "../../constants/releases/RequirementConstants.js";

export default function GetSection({onSignIn}) {
    return (
        <div className="border-t border-line bg-bg-2">
            <section id="get-started" className="db-section db-get">
                <div>
                    <h2 className="db-h2">Take A Whole Nation</h2>
                    <ol className="db-get-steps">
                        <li>Make a free account</li>
                        <li>Download the game for your computer</li>
                        <li>Sign in and pick a nation</li>
                    </ol>
                    <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
                        <PlayCTA className="w-full sm:w-auto" />
                        <button type="button" onClick={() => onSignIn("signin")} className="db-link">
                            I Have An Account
                        </button>
                    </div>
                </div>
                <dl className="db-needs">
                    {REQUIREMENTS.map(([name, main, more]) => (
                        <div key={name}>
                            <dt>{name}</dt>
                            <dd>
                                {main}
                                <span>{more}</span>
                            </dd>
                        </div>
                    ))}
                </dl>
            </section>
        </div>
    );
}
