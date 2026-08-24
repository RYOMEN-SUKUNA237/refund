import { useState } from "react";
import { ArrowRight, Loader2, MailCheck, ShieldCheck } from "lucide-react";
import { useSession } from "@/lib/auth";
import { AuthError, EmailConfirmationRequired } from "@/lib/providers/types";

/**
 * Sign in / create account for the customer portal.
 *
 * One form, two modes. Errors from the provider are shown verbatim because
 * they are already written for a person ("No account found for that email"),
 * and inventing a friendlier message on top would only hide what happened.
 */
export default function AuthScreen() {
  const { signIn, signUp } = useSession();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "signup") await signUp({ email, password, name });
      else await signIn({ email, password });
    } catch (e) {
      // A signup awaiting confirmation succeeded — it just has no session yet.
      if (e instanceof EmailConfirmationRequired) {
        setPending(e.email);
      } else {
        setError(
          e instanceof AuthError || e instanceof Error
            ? e.message
            : "Something went wrong. Please try again.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  if (pending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
        <div className="w-full max-w-[400px] rounded-xl border border-border bg-card p-7 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15">
            <MailCheck size={20} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-[21px] font-bold tracking-tight text-foreground">
            Check your inbox
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
            We sent a confirmation link to <strong className="text-foreground">{pending}</strong>.
            Open it and your account is ready — it can take a minute to arrive.
          </p>
          <button
            onClick={() => {
              setPending(null);
              setMode("signin");
              setPassword("");
            }}
            className="mt-6 w-full rounded-lg bg-primary px-4 py-2.5 text-[14px] font-semibold text-primary-foreground"
          >
            I have confirmed — sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-primary">
            <ShieldCheck size={20} className="text-primary-foreground" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-[24px] font-bold tracking-tight text-foreground">
            {mode === "signin" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="mt-1.5 text-[13.5px] text-muted-foreground">
            {mode === "signin"
              ? "Sign in to track your refunds and message support."
              : "Track refunds, follow each step, and talk to support in one place."}
          </p>
        </div>

        <form
          onSubmit={submit}
          className="rounded-xl border border-border bg-card p-6 shadow-sm"
          noValidate
        >
          {mode === "signup" && (
            <div className="mb-4">
              <label htmlFor="auth-name" className="mb-1.5 block text-[13px] font-medium text-foreground">
                Full name
              </label>
              <input
                id="auth-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                required
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
              />
            </div>
          )}

          <div className="mb-4">
            <label htmlFor="auth-email" className="mb-1.5 block text-[13px] font-medium text-foreground">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
            />
          </div>

          <div className="mb-5">
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-[13px] font-medium text-foreground"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
            />
            {mode === "signup" && (
              <p className="mt-1.5 text-[12px] text-muted-foreground">At least 8 characters.</p>
            )}
          </div>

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
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-[14px] font-semibold text-primary-foreground transition-opacity disabled:opacity-60"
          >
            {busy ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <>
                {mode === "signin" ? "Sign in" : "Create account"}
                <ArrowRight size={15} aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-[13px] text-muted-foreground">
          {mode === "signin" ? "No account yet?" : "Already have an account?"}{" "}
          <button
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setError(null);
            }}
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            {mode === "signin" ? "Create one" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}
