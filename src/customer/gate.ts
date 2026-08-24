import { useEffect, useState } from "react";

/**
 * How the customer portal is addressed.
 *
 * This lives apart from `CustomerApp` on purpose: `App.tsx` needs the constant
 * to decide what to render, and importing it from the component module would
 * be a static import of the whole portal — which silently undoes the lazy
 * boundary and ships the portal to every marketing visitor. Same reason
 * `admin/gate.ts` is separate from `AdminApp`.
 */
export const CUSTOMER_HASH = "/account";

function matches(hash: string): boolean {
  return hash === `#${CUSTOMER_HASH}` || hash.startsWith(`#${CUSTOMER_HASH}/`);
}

/** True while the current hash addresses the customer portal. */
export function useCustomerHash(): boolean {
  const [active, setActive] = useState(() =>
    typeof window === "undefined" ? false : matches(window.location.hash),
  );

  useEffect(() => {
    const onHashChange = () => setActive(matches(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return active;
}
