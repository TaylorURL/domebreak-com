// This client only reads. Every write goes through a db-* edge function (see
// createEdgeInvoker in DatabaseService.js).
import {createClient} from "@supabase/supabase-js";
import {persistKey, removeKey} from "../storage/LocalDataService.js";

const authStorage = {
    getItem: (k) => localStorage.getItem(k),
    setItem: (k, v) => {
        localStorage.setItem(k, v);
        persistKey(k);
    },
    removeItem: (k) => removeKey(k),
};

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
    auth: {storage: authStorage, persistSession: true, autoRefreshToken: true, storageKey: "domebreak.auth"},
});
