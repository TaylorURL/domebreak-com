import {Component} from "react";
import {cn} from "../../utils/styles/ClassNameUtility.js";
import {button, ctaRow, panel} from "../../constants/styles/VariantConstants.js";

// A page that fails to load would otherwise blank the whole site, nav included. This
// keeps the failure to that page and explains it.
export default class RouteErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = {failed: false};
    }

    static getDerivedStateFromError() {
        return {failed: true};
    }

    // A reader who moves to another page gets that page rather than the failure
    // they were already shown.
    componentDidUpdate(prevProps) {
        if (this.state.failed && prevProps.resetKey !== this.props.resetKey) this.setState({failed: false});
    }

    render() {
        if (!this.state.failed) return this.props.children;

        return (
            <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-bg px-5 text-text">
                <div aria-hidden className="pointer-events-none absolute inset-0 db-grid" />
                <div aria-hidden className="pointer-events-none absolute inset-0 db-vignette" />
                <div className={cn(panel({frame: "glass"}), "w-full max-w-[560px] p-[26px] text-center sm:p-10")}>
                    <h1 className="text-[clamp(1.5rem,4vw,2.2rem)] font-semibold leading-[1.1] tracking-[-0.02em]">
                        This page did not load
                    </h1>
                    <p className="mt-4 text-[15px] leading-relaxed text-dim">
                        Part of the site failed to arrive. Reload the page and it should come back.
                    </p>
                    <div className={cn(ctaRow({align: "center"}), "mt-8 border-t border-hair pt-6")}>
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            className={cn(button({variant: "primary", size: "lg"}))}
                        >
                            Reload the Page
                        </button>
                        <a href="#/" className={cn(button({variant: "ghost", size: "lg"}))}>
                            Back to the Home Page
                        </a>
                    </div>
                </div>
            </div>
        );
    }
}
