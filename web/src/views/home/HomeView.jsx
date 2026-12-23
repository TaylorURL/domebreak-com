import {useEffect} from "react";
import Nav from "../../components/layout/Nav.jsx";
import Footer from "../../components/layout/Footer.jsx";
import Hero from "../../components/landing/Hero.jsx";
import Doctrine from "../../components/landing/Doctrine.jsx";
import MatchSection from "../../components/landing/MatchSection.jsx";
import PlaySection from "../../components/landing/PlaySection.jsx";

export default function HomeView({onSignIn, onShowShortcuts}) {
    // The browser looks for an address like /#play before this page is drawn, so it is scrolled to here.
    useEffect(() => {
        const id = window.location.hash.slice(1);
        if (id && !id.startsWith("/")) document.getElementById(id)?.scrollIntoView({behavior: "auto"});
    }, []);

    return (
        <div className="relative min-h-dvh bg-bg text-text">
            <Nav onSignIn={onSignIn} />
            <main>
                <Hero />
                <Doctrine />
                <MatchSection />
                <PlaySection onSignIn={onSignIn} />
            </main>
            <Footer onShowShortcuts={onShowShortcuts} />
        </div>
    );
}
