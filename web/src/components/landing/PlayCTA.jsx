import {cn} from "../../utils/styles/ClassNameUtility.js";
import {button} from "../../constants/styles/VariantConstants.js";
import {useAccount} from "../../hooks/accounts/useAccount.js";
import {isDownloadRoute} from "../../hooks/routing/useHashRoute.js";

// The main "Play Free" action. It leads to the download page; once there it opens sign-up, and a signed-in
// visitor, who has the installers in front of them, gets none.
export default function PlayCTA({className, size = "lg", onClick, onSignIn, id}) {
    const {loading, signedIn} = useAccount();
    const look = cn(button({variant: "primary", size}), className);

    if (isDownloadRoute()) {
        if (loading || signedIn) return null;
        const open = () => {
            onClick?.();
            onSignIn("signup");
        };
        return (
            <button type="button" onClick={open} className={look}>
                Play Free
            </button>
        );
    }
    return (
        <a id={id} href="#/download" onClick={onClick} className={look}>
            Play Free
        </a>
    );
}
