import { useState } from "react";
import { KeyRound, Loader2, ShieldAlert } from "lucide-react";
import { useSession } from "@/lib/auth";
import { AuthError } from "@/lib/providers/types";

/**
 * Sign-in for the operations console.
 *
 * The secret hash keeps the console out of sight; it is not access control.
 * Once the data lives in Postgres, row-level security decides what a session
 * can read, and every console policy is gated on `is_merchant()` — so an
 * unauthenticated browser here would simply see nothing. This screen is what
 * makes the console usable at all against a real database.
 *
 * A customer account signing in here is refused rather than shown an empty
 * console: their session is real, it just has no merchant rights.
 */
export default function ConsoleAuth() {
  const { signIn, signOut, user } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wrongRole = user !== null && user.role !== "merchant";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const signedIn = await signIn({ email, password });
      if (signedIn && signedIn.role !== "merchant") {
        setError("That account does not have console access.");
      }
    } catch (e) {
      setError(
        e instanceof AuthError || e instanceof Error
          ? e.message
          : "Sign in failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
      <div className="w-full max-w-[380px]">
        <div className="mb-7 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-sidebar">
            <KeyRound size={19} className="text-primary" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-[22px] font-bold tracking-tight text-foreground">
            Operations console
          </h1>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            Merchant accounts only.
          </p>
        </div>

        {wrongRole ? (
          <div className="rounded-xl border border-border bg-card p-6 text-center">
            <ShieldAlert size={20} className="mx-auto text-amber-500" aria-hidden="true" />
            <p className="mt-3 text-[14px] font-medium text-foreground">
              {user.email} is a customer account
            </p>
            <p className="mt-1.5 text-[13px] text-muted-foreground">
              It can use the refund portal, but not this console.
            </p>
            <button
              onClick={() => signOut()}
              className="mt-5 w-full rounded-lg bg-primary px-4 py-2.5 text-[13.5px] font-semibold text-primary-foreground"
            >
              Sign in as someone else
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="rounded-xl border border-border bg-card p-6" noValidate>
            <label htmlFor="console-email" className="mb-1.5 block text-[13px] font-medium text-foreground">
              Email
            </label>
            <input
              id="console-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className="mb-4 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
            />

            <label
              htmlFor="console-password"
              className="mb-1.5 block text-[13px] font-medium text-foreground"
            >
              Password
            </label>
            <input
              id="console-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="mb-5 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
            />

            {error && (
              <p
                role="alert"
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-[14px] font-semibold text-primary-foreground disabled:opacity-60"
            >
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : "Sign in"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
