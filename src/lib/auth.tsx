import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { provider } from "@/lib/providers";
import type { AppUser, SignInParams, SignUpParams } from "@/lib/providers/types";

/**
 * Session state for the customer portal.
 *
 * Every call goes through `provider`, never through an implementation, so the
 * day Supabase Auth takes over none of this file changes.
 */

interface SessionValue {
  readonly user: AppUser | null;
  readonly loading: boolean;
  /** Resolves with the signed-in user so callers can check their role. */
  readonly signIn: (params: SignInParams) => Promise<AppUser>;
  readonly signUp: (params: SignUpParams) => Promise<AppUser>;
  readonly signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    provider
      .getCurrentUser()
      .then((u) => {
        if (!cancelled) setUser(u);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (params: SignInParams) => {
    const next = await provider.signIn(params);
    setUser(next);
    return next;
  }, []);

  const signUp = useCallback(async (params: SignUpParams) => {
    const next = await provider.signUp(params);
    setUser(next);
    return next;
  }, []);

  const signOut = useCallback(async () => {
    await provider.signOut();
    setUser(null);
  }, []);

  const value = useMemo<SessionValue>(
    () => ({ user, loading, signIn, signUp, signOut }),
    [user, loading, signIn, signUp, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside a SessionProvider.");
  return ctx;
}
