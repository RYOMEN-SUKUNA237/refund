import { Suspense, lazy } from "react";
import MarketingSite from "@/marketing/MarketingSite";
import { useAdminHash } from "@/admin/gate";
import { useCustomerHash } from "@/customer/gate";

/**
 * Three surfaces, one bundle entry.
 *
 *   /                        the public site
 *   #/account                the customer portal — linked from "Sign in"
 *   #/ops-console-7f3a       the operations console — linked from nowhere
 *
 * The console is loaded lazily and only when the hash addresses it, so a
 * visitor who never types that hash never downloads its chunk. The portal is a
 * separate surface from the console: linking to it does not expose the console.
 */
const AdminApp = lazy(() => import("@/admin/AdminApp"));
const CustomerApp = lazy(() => import("@/customer/CustomerApp"));

function Loading({ label }: { label: string }) {
  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" />
        {label}
      </div>
    </div>
  );
}

export default function App() {
  const adminRequested = useAdminHash();
  const customerRequested = useCustomerHash();

  if (adminRequested) {
    return (
      <Suspense fallback={<Loading label="Loading console…" />}>
        <AdminApp />
      </Suspense>
    );
  }

  if (customerRequested) {
    return (
      <Suspense fallback={<Loading label="Loading your account…" />}>
        <CustomerApp />
      </Suspense>
    );
  }

  return <MarketingSite />;
}
