import {useContext} from "react";
import {AccountContext} from "../../context/accounts/AccountContext.jsx";

export function useAccount() {
    const v = useContext(AccountContext);
    if (!v) throw new Error("useAccount must be used within AccountProvider");
    return v;
}
