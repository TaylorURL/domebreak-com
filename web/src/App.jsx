import {Suspense, useEffect, useMemo, useState} from "react";
import SplitRail from "@taylorurl/split-rail";
import Nav from "./components/layout/Nav.jsx";
import RaidSection from "./components/raids/RaidSection.jsx";
import ArsenalSection from "./components/landing/ArsenalSection.jsx";
import MatchSection from "./components/landing/MatchSection.jsx";
import ModesSection from "./components/landing/ModesSection.jsx";
import GetSection from "./components/landing/GetSection.jsx";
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
    // An address like #play is opened before its section is drawn, so the browser can't find it.
    useEffect(() => {
        const id = window.location.hash.slice(1);
        if (id && !id.startsWith("/")) document.getElementById(id)?.scrollIntoView({behavior: "instant"});
    }, []);

    return (
        <div className="relative min-h-dvh bg-bg text-text">
            <Nav onSignIn={onSignIn} />
            <main>
                <RaidSection />
                <ArsenalSection />
                <MatchSection />
                <ModesSection />
                <GetSection onSignIn={onSignIn} />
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
