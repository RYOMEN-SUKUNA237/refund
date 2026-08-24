import type { PaymentProvider } from "./types";
import { localProvider } from "./local";
import { createSupabaseProvider } from "./supabase";

/**
 * Which adapter the app talks to.
 *
 * UI code imports `provider` from here and only ever sees the
 * `PaymentProvider` interface — it cannot reach an implementation directly,
 * which is what makes swapping the backend this one file rather than a rewrite.
 *
 * Supabase takes over as soon as the URL and a browser key are present. The
 * key name differs by project age: newer projects issue a "publishable" key
 * (`sb_publishable_…`), older ones an "anon" key. Both are the same thing —
 * a public identifier that RLS, not secrecy, backs. Either name works here.
 *
 * A service-role / secret key must never appear in these variables. It
 * bypasses every row-level security policy, and anything in a `VITE_` variable
 * is compiled into the browser bundle for the whole world to read.
 */
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

/** The backend in use, for the "where is my data" line in Settings. */
export const backendName: "supabase" | "local" = isSupabaseConfigured ? "supabase" : "local";

if (import.meta.env.DEV && supabaseKey?.includes("secret")) {
  throw new Error(
    "A Supabase secret key is set in a VITE_ variable. That key bypasses row-level " +
      "security and would ship inside the browser bundle. Use the publishable key.",
  );
}

export const provider: PaymentProvider =
  isSupabaseConfigured && supabaseUrl && supabaseKey
    ? createSupabaseProvider(supabaseUrl, supabaseKey)
    : localProvider;

export { resetLocalData } from "./local";
export type { PaymentProvider } from "./types";
