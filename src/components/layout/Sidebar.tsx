import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { provider } from "@/lib/providers";
import { totalUnread } from "@/lib/derive";
import {
  LayoutDashboard, RefreshCw, Users, BarChart3,
  MessageSquare, ScrollText, Settings, X, Store,
  ChevronRight,
} from "lucide-react";

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

const NAV_GROUPS: { group: string; items: NavItem[] }[] = [
  {
    group: "Overview",
    items: [
      { label: "Dashboard",     to: "/",             icon: LayoutDashboard },
    ],
  },
  {
    group: "Refunds",
    items: [
      { label: "Refund Queue",  to: "/refunds",      icon: RefreshCw },
      { label: "Analytics",     to: "/analytics",    icon: BarChart3 },
    ],
  },
  {
    group: "Customers",
    items: [
      { label: "Customers",     to: "/customers",    icon: Users },
      { label: "Messages",      to: "/tickets",      icon: MessageSquare },
    ],
  },
  {
    group: "Admin",
    items: [
      { label: "Activity Log",  to: "/activity",     icon: ScrollText },
      { label: "Settings",      to: "/settings",     icon: Settings },
    ],
  },
];

interface SidebarProps {
  onClose?: () => void;
  mobile?: boolean;
}

/** Unread messages from customers — derived from the threads, never stored. */
function useInboxUnread(): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let alive = true;
    const read = () =>
      provider
        .listSupportTickets()
        .then((tickets) => {
          if (alive) setCount(totalUnread(tickets, "merchant"));
        })
        .catch(() => {});
    read();
    // Customers write from another surface, so poll while the console is open.
    const timer = window.setInterval(read, 4000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  return count;
}

export default function Sidebar({ onClose, mobile }: SidebarProps) {
  const unread = useInboxUnread();

  return (
    <aside className="flex h-full w-64 flex-col bg-sidebar text-sidebar-foreground">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
            <Store size={16} className="text-white" />
          </div>
          <div>
            <p className="text-[13px] font-semibold text-white font-display leading-tight">Merchant Hub</p>
            <p className="text-[11px] text-slate-400 leading-tight">Refund Center</p>
          </div>
        </div>
        {mobile && (
          <button
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-6">
        {NAV_GROUPS.map(({ group, items }) => (
          <div key={group}>
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500 font-display">
              {group}
            </p>
            <ul className="space-y-0.5">
              {items.map(({ label, to, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === "/"}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-all ${
                        isActive
                          ? "bg-white/10 text-white"
                          : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon size={15} className={isActive ? "text-primary" : "group-hover:text-slate-300"} />
                        <span className="flex-1">{label}</span>
                        {to === "/tickets" && unread > 0 && (
                          <span className="min-w-[18px] rounded-full bg-primary px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-primary-foreground">
                            {unread}
                          </span>
                        )}
                        {isActive && <ChevronRight size={12} className="text-slate-500" />}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="border-t border-white/10 px-4 py-4">
        <div className="flex items-center gap-3">
          <div className="h-7 w-7 rounded-full bg-primary/20 flex items-center justify-center text-[11px] font-bold text-primary">
            ST
          </div>
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-slate-200 truncate">Store Team</p>
            <p className="text-[11px] text-slate-500 truncate">admin@store.com</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
