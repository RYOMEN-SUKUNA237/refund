import { HashRouter, Routes, Route } from "react-router-dom";
import { SessionProvider, useSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/providers";
import ConsoleAuth from "./ConsoleAuth";
import Shell from "@/components/layout/Shell";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import Overview from "@/pages/Overview";
import RefundQueue from "@/pages/RefundQueue";
import NewRefund from "@/pages/NewRefund";
import RefundDetail from "@/pages/RefundDetail";
import Customers from "@/pages/Customers";
import Analytics from "@/pages/Analytics";
import SupportTickets from "@/pages/SupportTickets";
import ActivityLog from "@/pages/ActivityLog";
import SettingsPage from "@/pages/Settings";
import { ADMIN_HASH } from "./gate";

function Guarded({ children }: { children: React.ReactNode }) {
  return <ErrorBoundary>{children}</ErrorBoundary>;
}

/**
 * The operations console.
 *
 * Every route lives under the console's hash prefix, so the console's own
 * navigation can never produce a public URL — and nothing on the public site
 * links here. See `gate.ts` for how it is reached.
 */
function ConsoleRoutes() {
  return (
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Guarded><Overview /></Guarded>} />
          <Route path="refunds" element={<Guarded><RefundQueue /></Guarded>} />
          <Route path="refunds/new" element={<Guarded><NewRefund /></Guarded>} />
          <Route path="refunds/:id" element={<Guarded><RefundDetail /></Guarded>} />
          <Route path="customers" element={<Guarded><Customers /></Guarded>} />
          <Route path="analytics" element={<Guarded><Analytics /></Guarded>} />
          <Route path="tickets" element={<Guarded><SupportTickets /></Guarded>} />
          <Route path="activity" element={<Guarded><ActivityLog /></Guarded>} />
          <Route path="settings" element={<Guarded><SettingsPage /></Guarded>} />
        </Route>
      </Routes>
  );
}

/**
 * Gate the console on a merchant session.
 *
 * With the local adapter there is nothing to authenticate against, so the
 * console opens straight away and the hash is the only barrier. Against
 * Supabase every policy is gated on `is_merchant()`, so a session is required
 * or the console would render empty tables and confusing errors.
 */
function Gate() {
  const { user, loading } = useSession();

  if (!isSupabaseConfigured) return <ConsoleRoutes />;

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    );
  }

  if (!user || user.role !== "merchant") return <ConsoleAuth />;

  return <ConsoleRoutes />;
}

export default function AdminApp() {
  return (
    <HashRouter basename={ADMIN_HASH}>
      <SessionProvider>
        <Gate />
      </SessionProvider>
    </HashRouter>
  );
}
