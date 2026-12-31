// Friends surface: reads under RLS, writes through db-social.
import {supabase} from "../supabase/SupabaseService.js";
import {createEdgeInvoker, currentUserId} from "../supabase/DatabaseService.js";

const invoke = createEdgeInvoker("db-social");

export const requestFriend = (username) => invoke({action: "request", username});
export const acceptFriend = (id) => invoke({action: "accept", id});
export const removeFriend = (id) => invoke({action: "remove", id});

// Returns {id, status, direction, other}. direction is 'out' when the user sent the request
// and 'in' when they got it, which decides whether a pending row shows Accept or Cancel. Returns null when the
// read failed.
export async function fetchFriends() {
    const uid = await currentUserId();
    if (!uid) return [];
    const {data, error} = await supabase
        .from("friendships")
        .select(
            "id, status, requester, addressee, req:profiles!friendships_requester_fkey(id, username, last_seen), add:profiles!friendships_addressee_fkey(id, username, last_seen)",
        );
    if (error) return null;
    return (data ?? []).map((f) => {
        const out = f.requester === uid;
        const other = out ? f.add : f.req;
        return {id: f.id, status: f.status, direction: out ? "out" : "in", other};
    });
}
