import { useEffect, useState } from "react";

/**
 * How the operations console is reached.
 *
 * The public site and the console share a bundle but never share a link. The
 * console mounts only when the URL hash starts with this prefix, which you have
 * to type — there is no anchor, button, or redirect anywhere in the marketing
 * site that produces it, and the console's own links stay under the same hash
 * so they cannot leak a public path.
 *
 * To be clear about what this is: obscurity for a portfolio build, not
 * authentication. A real deployment puts SSO in front of the console; this only
 * keeps the two surfaces separate.
 */
export const ADMIN_HASH = "/ops-console-7f3a";

function matches(hash: string): boolean {
  return hash === `#${ADMIN_HASH}` || hash.startsWith(`#${ADMIN_HASH}/`);
}

/** True while the current hash addresses the console. */
export function useAdminHash(): boolean {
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
