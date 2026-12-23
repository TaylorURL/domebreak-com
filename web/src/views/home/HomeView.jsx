import {useCallback, useRef, useState} from "react";
import Nav from "../../components/layout/Nav.jsx";
import Footer from "../../components/layout/Footer.jsx";
import StrikeChart from "../../components/charts/StrikeChart.jsx";
import {useAnchorLanding} from "../../hooks/navigation/useAnchorLanding.js";
import {useStrikeClock} from "../../hooks/strikes/useStrikeClock.js";
import AttackSteps from "./parts/AttackSteps.jsx";
import ChartReadout from "./parts/ChartReadout.jsx";
import GameScreens from "./parts/GameScreens.jsx";
import HeroIntro from "./parts/HeroIntro.jsx";
import MatchGuide from "./parts/MatchGuide.jsx";
import PlayDetails from "./parts/PlayDetails.jsx";

// The home page is one attack. The chart holds still beside the text (above it on a phone) and the scroll runs its clock.
export default function HomeView({onSignIn, onShowShortcuts}) {
    const story = useRef(null);
    const frames = useRef(new Set());
    const [ready, setReady] = useState(false);
    const clock = useStrikeClock(story);
    useAnchorLanding();
    const onFrame = useCallback((now) => frames.current.forEach((listener) => listener(now)), []);
    const onReady = useCallback(() => setReady(true), []);
    const eachFrame = useCallback((listener) => {
        frames.current.add(listener);
        return () => frames.current.delete(listener);
    }, []);

    return (
        <div className="relative min-h-dvh bg-bg text-text">
            <Nav onSignIn={onSignIn} />
            <main className="pt-[var(--header)]">
                <div
                    ref={story}
                    className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,61%)] lg:grid-rows-[auto_1fr] xl:grid-cols-[calc(max(0px,(100vw-1280px)/2)+480px)_minmax(0,1fr)]"
                >
                    <HeroIntro onSignIn={onSignIn} />
                    <div
                        data-chart
                        className="sticky top-[var(--header)] z-10 h-[46svh] min-h-[300px] border-y border-line lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[calc(100svh-var(--header))] lg:min-h-[560px] lg:self-start lg:border-y-0 lg:border-l"
                    >
                        <StrikeChart clock={clock} onFrame={onFrame} onReady={onReady} className="absolute inset-0" />
                        {ready && <ChartReadout clock={clock} eachFrame={eachFrame} />}
                    </div>
                    <AttackSteps clock={clock} />
                </div>
                <MatchGuide />
                <GameScreens />
                <PlayDetails onSignIn={onSignIn} />
            </main>
            <Footer onShowShortcuts={onShowShortcuts} />
        </div>
    );
}
