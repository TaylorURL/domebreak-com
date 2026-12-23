import {Component} from "react";

// A scene that fails to load or draw leaves the still in place instead of taking the page down.
export default class SceneBoundary extends Component {
    state = {failed: false};

    static getDerivedStateFromError() {
        return {failed: true};
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}
