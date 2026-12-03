// The animated center of a fallout cloud; the area it damages is drawn by useLiveLayers. `intensity` (0..1)
// fades it in and out with the cloud.
import Icon from "../icons/Icon.jsx";

export default function FalloutCloud({intensity = 1}) {
    return (
        <div className="db-fallout" style={{"--i": intensity}}>
            <span className="db-fallout-glow" />
            <span className="db-fallout-ring" />
            <span className="db-fallout-ring two" />
            <span className="db-fallout-core">
                <Icon name="radiation" size={13} />
            </span>
        </div>
    );
}
