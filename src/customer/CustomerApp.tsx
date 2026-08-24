import { useEffect, useState } from "react";
import { HashRouter, NavLink, Outlet, Route, Routes, useNavigate } from "react-router-dom";
import { ArrowLeft, LayoutDashboard, LogOut, MessageSquare, Receipt } from "lucide-react";
import { SessionProvider, useSession } from "@/lib/auth";
import { provider } from "@/lib/providers";
import { totalUnread } from "@/lib/derive";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import { CUSTOMER_HASH } from "./gate";
import AuthScreen from "./AuthScreen";
import Dashboard from "./pages/Dashboard";
import RefundDetail from "./pages/RefundDetail";
import Messages from "./pages/Messages";
import NewRequest from "./pages/NewRequest";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/requests/new", label: "New request", icon: Receipt, end: false },
  { to: "/messages", label: "Messages", icon: MessageSquare, end: false },
] as const;

/** Unread badge on the Messages tab, derived from the conversations themselves. */
function useUnread(): number {
  const { user } = useSession();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!user?.customerId) return;
    let alive = true;
    const read = () => {
      provider
        .listSupportTickets({ customerId: user.customerId! })
        .then((tickets) => {
          if (alive) setCount(totalUnread(tickets, "customer"));
        })
        .catch(() => {});
    };
    read();
    // The merchant answers from another surface, so poll while the tab is open.
    const timer = window.setInterval(read, 4000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [user?.customerId]);

  return count;
}

function PortalShell() {
  const { user, signOut } = useSession();
  const unread = useUnread();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1100px] items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-[13px] font-bold text-primary-foreground">
              M
            </span>
            <div className="leading-tight">
              <p className="font-display text-[15px] font-bold text-foreground">Meridian</p>
              <p className="text-[11px] text-muted-foreground">Refund centre</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-[13px] text-muted-foreground sm:inline">{user?.email}</span>
            <button
              onClick={async () => {
                await signOut();
                navigate("/");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              <LogOut size={14} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-[1100px] gap-1 px-3">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex items-center gap-2 border-b-2 px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
                  isActive
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`
              }
            >
              <item.icon size={15} aria-hidden="true" />
              {item.label}
              {item.label === "Messages" && unread > 0 && (
                <span className="ml-0.5 min-w-[18px] rounded-full bg-primary px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-primary-foreground">
                  {unread}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-[1100px] px-5 py-8">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="mx-auto max-w-[1100px] px-5 pb-10">
        <a
          href="#/"
          className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to meridian.com
        </a>
      </footer>
    </div>
  );
}

function Gate() {
  const { user, loading } = useSession();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    );
  }

  if (!user) return <AuthScreen />;

  return (
    <Routes>
      <Route element={<PortalShell />}>
        <Route index element={<Dashboard />} />
        <Route path="requests/new" element={<NewRequest />} />
        <Route path="requests/:id" element={<RefundDetail />} />
        <Route path="messages" element={<Messages />} />
        <Route path="messages/:id" element={<Messages />} />
        <Route path="*" element={<Dashboard />} />
      </Route>
    </Routes>
  );
}

/**
 * The customer portal.
 *
 * A third surface, separate from both the marketing site and the operations
 * console. It reads and writes through the same `provider` the console uses, so
 * a refund the merchant edits shows up here and a message sent here lands in
 * the merchant's inbox — one database, two audiences.
 */
export default function CustomerApp() {
  return (
    <HashRouter basename={CUSTOMER_HASH}>
      <SessionProvider>
        <Gate />
      </SessionProvider>
    </HashRouter>
  );
}
