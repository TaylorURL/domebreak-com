import React from "react";
import {createRoot} from "react-dom/client";
import App from "./App.jsx";
import {keepWorkingScrollTimelines} from "./utils/motion/ScrollTimelineUtility.js";
import "./styles/index.css";

keepWorkingScrollTimelines();

// Replaces the prerendered home page instead of hydrating it; EntryServer.jsx explains why.
createRoot(document.getElementById("root")).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
);

// Tells the reload check in index.html that the JS loaded, so it does nothing.
window.__domebreakBooted = true;
