import {Suspense, useMemo, useState} from "react";
import SplitRail from "@taylorurl/split-rail";
import Nav from "./components/layout/Nav.jsx";
import Hero from "./components/landing/Hero.jsx";
import Manifesto from "./components/landing/Manifesto.jsx";
import PlayBand from "./components/landing/PlayBand.jsx";
import ShowcaseSection from "./components/landing/ShowcaseSection.jsx";
import StatBand from "./components/landing/StatBand.jsx";
import FeatureGrid from "./components/landing/FeatureGrid.jsx";
import CTABand from "./components/landing/CTABand.jsx";
import Footer from "./components/layout/Footer.jsx";
import AuthModal from "./components/accounts/AuthModal.jsx";
import ShortcutsOverlay from "./components/layout/ShortcutsOverlay.jsx";
import {AccountProvider} from "./context/accounts/AccountContext.jsx";
import {useAccount} from "./hooks/accounts/useAccount.js";
import {useHotkeys} from "./hooks/input/useHotkeys.js";
import RouteErrorBoundary from "./components/layout/RouteErrorBoundary.jsx";
import lazyRoute from "./services/routing/LazyRouteService.js";
import {
    useHashRoute,
    isHomeRoute,
    isWikiRoute,
    isDownloadRoute,
    isAdminRoute,
    isPrivacyRoute,
    isTermsRoute,
    isContactRoute,
} from "./hooks/routing/useHashRoute.js";
import useDocumentMeta from "./hooks/seo/useDocumentMeta.js";
import {SHORTCUTS, scrollToId} from "./utils/navigation/NavigationUtility.js";

// Each page loads as its own file, so a visit to the home page doesn't download the
// pages most visitors never open.
const WikiView = lazyRoute(() => import("./views/wiki/WikiView.jsx"));
const DownloadView = lazyRoute(() => import("./views/downloads/DownloadView.jsx"));
const DownloadLockedView = lazyRoute(() => import("./views/downloads/DownloadLockedView.jsx"));
const AdminView = lazyRoute(() => import("./views/admin/AdminView.jsx"));
const PrivacyView = lazyRoute(() => import("./views/legal/PrivacyView.jsx"));
const TermsView = lazyRoute(() => import("./views/legal/TermsView.jsx"));
const ContactView = lazyRoute(() => import("./views/contact/ContactView.jsx"));
const NotFoundView = lazyRoute(() => import("./views/errors/NotFoundView.jsx"));

function Landing({onSignIn, onShowShortcuts}) {
    return (
        <div className="relative min-h-dvh bg-bg text-text">
            <Nav onSignIn={onSignIn} />
            <main>
                {/* Bands alternate the ground down the page: --bg for a section
                    on the base surface, .db-band for one on the raised one. */}
                <Hero onSignIn={onSignIn} />

                <div id="doctrine" className="db-band scroll-mt-16 border-t border-line">
                    <Manifesto />
                </div>

                {/* Featured "play free" band — create account + download. */}
                <PlayBand onSignIn={onSignIn} />

                <ShowcaseSection
                    index="01"
                    side="left"
                    icon="reconsat"
                    kicker="The world map"
                    title="A map you can actually read"
                    body="Every capital, border, and city is real geography on a 3D globe. Switch the view between diplomacy, radar coverage, defense range and population to read the whole theater at a glance."
                    points={[
                        "222 nations on the real world map",
                        "Zoom from the whole globe down to a single city",
                        "Overlays: diplomacy, radar, defense range, population",
                    ]}
                    image="/shots/command-map.webp"
                    imageAlt="DomeBreak command map of North America on the 3D globe"
                />

                <div className="db-band border-y border-line">
                    <ShowcaseSection
                        index="02"
                        side="right"
                        icon="dome"
                        kicker="Build the dome"
                        title="Early warning to intercept"
                        body="Blanket your territory in radar and early warning, then layer it in depth: close-in guns, interceptors, THAAD, and a directed-energy grid. Every sensor and launch site is placed by you and paid for."
                        points={[
                            "Radar and early-warning coverage across your territory",
                            "Close-in guns, interceptors, THAAD, and directed energy in depth",
                            "Objectives guide you from first bunker to full dome",
                        ]}
                        image="/shots/radar-coverage.webp"
                        imageAlt="DomeBreak console showing radar coverage over North America"
                    />
                </div>

                <StatBand />

                <div className="db-band border-y border-line">
                    <ShowcaseSection
                        index="03"
                        side="left"
                        icon="silo"
                        kicker="Plan the strike"
                        title="Plan the attack, then let it fly"
                        body="Offense is deliberate. Open battle planning, pick your launchers, choose targets, route the trajectory across the globe, and commit. It all plays out in real time."
                        points={[
                            "Author multi-launcher attack plans on the globe",
                            "Choose targets and preview trajectories before you commit",
                            "Standard, cluster, hypersonic, and thermonuclear MIRV warheads",
                        ]}
                        image="/shots/battle-plan.webp"
                        imageAlt="DomeBreak battle planning panel"
                    />
                </div>

                <ShowcaseSection
                    index="04"
                    side="right"
                    icon="factory"
                    kicker="Run the nation"
                    title="Every silo is paid for"
                    body="You run the whole country. The army is one part of it. Balance GDP, industry, and stability while rival nations pressure your borders. Overreach and the home front cracks."
                    points={[
                        "GDP, industry, leadership, and stability all in play",
                        "Real-time clock: pause, or run from 0.5× to 10×",
                        "Diplomacy with every rival nation",
                    ]}
                    image="/shots/wartime-command.webp"
                    imageAlt="DomeBreak console at war, a missile inbound on New England while the status strip tracks GDP"
                />

                <div className="db-band border-y border-line">
                    <FeatureGrid />
                </div>

                <CTABand onSignIn={onSignIn} />
            </main>
            <Footer onShowShortcuts={onShowShortcuts} />
        </div>
    );
}

function Shell() {
    const {signedIn, loading} = useAccount();
    const [authOpen, setAuthOpen] = useState(false);
    const [authMode, setAuthMode] = useState("signin");
    const [shortcutsOpen, setShortcutsOpen] = useState(false);
    const [hash] = useHashRoute();
    // First match wins, home last. One list keeps each page and its title in step.
    const route =
        [
            ["wiki", isWikiRoute],
            ["admin", isAdminRoute],
            ["download", isDownloadRoute],
            ["privacy", isPrivacyRoute],
            ["terms", isTermsRoute],
            ["contact", isContactRoute],
            // Home covers no hash, #/ and in-page anchors like #play. Any other unknown
            // route gets the not-found page, not home.
            ["home", isHomeRoute],
        ].find(([, matches]) => matches(hash))?.[0] ?? "notFound";
    useDocumentMeta(route);

    const handlers = useMemo(() => {
        const h = {};
        for (const s of SHORTCUTS) h[s.key] = () => scrollToId(s.target);
        h["s"] = () => !signedIn && setAuthOpen(true);
        h["?"] = () => setShortcutsOpen((v) => !v);
        return h;
    }, [signedIn]);
    useHotkeys(handlers);

    // Anything but "signup", such as a click event, opens the sign-in tab.
    const openSignIn = (mode) => {
        setAuthMode(mode === "signup" ? "signup" : "signin");
        setAuthOpen(true);
    };
    const openShortcuts = () => setShortcutsOpen(true);

    return (
        <>
            {/* The placeholder keeps the background so there's no white flash. The error
                boundary stops a page that fails to load from breaking the site. */}
            <RouteErrorBoundary resetKey={route}>
                <Suspense fallback={<div className="min-h-dvh bg-bg" />}>
                    {route === "wiki" && <WikiView onSignIn={openSignIn} onShowShortcuts={openShortcuts} />}
                    {route === "admin" && <AdminView onSignIn={openSignIn} onShowShortcuts={openShortcuts} />}
                    {route === "download" &&
                        (signedIn ? (
                            <DownloadView onSignIn={openSignIn} onShowShortcuts={openShortcuts} />
                        ) : (
                            <DownloadLockedView
                                onSignIn={openSignIn}
                                onShowShortcuts={openShortcuts}
                                checking={loading}
                            />
                        ))}
                    {route === "privacy" && <PrivacyView onSignIn={openSignIn} onShowShortcuts={openShortcuts} />}
                    {route === "terms" && <TermsView onSignIn={openSignIn} onShowShortcuts={openShortcuts} />}
                    {route === "contact" && <ContactView onSignIn={openSignIn} onShowShortcuts={openShortcuts} />}
                    {route === "home" && <Landing onSignIn={openSignIn} onShowShortcuts={openShortcuts} />}
                    {route === "notFound" && <NotFoundView onSignIn={openSignIn} onShowShortcuts={openShortcuts} />}
                </Suspense>
            </RouteErrorBoundary>

            {/* Here so every page has it. It takes its colors from its container, so it gets
                the footer's background or it shows as a pale strip. */}
            <div className="border-t border-hair bg-bg text-text">
                <SplitRail />
            </div>

            <AuthModal open={authOpen} initialMode={authMode} onClose={() => setAuthOpen(false)} />
            <ShortcutsOverlay open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        </>
    );
}

export default function App() {
    return (
        <AccountProvider>
            <Shell />
        </AccountProvider>
    );
}
