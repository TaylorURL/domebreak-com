import {renderToStaticMarkup} from "react-dom/server";
import App from "./App.jsx";

// The signed-out home page as plain HTML for scripts/PrerenderService.mjs. React replaces it
// instead of hydrating, since the browser may differ from the build.
export function render() {
    return renderToStaticMarkup(<App />);
}
