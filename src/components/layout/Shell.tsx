import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Menu, Bell, Sun, Moon } from "lucide-react";
import Sidebar from "./Sidebar";

const PAGE_TITLES: Record<string, string> = {
  "/":          "Dashboard",
  "/refunds":   "Refund Queue",
  "/analytics": "Analytics",
  "/customers": "Customers",
  "/tickets":   "Messages",
  "/activity":  "Activity Log",
  "/settings":  "Settings",
};

export default function Shell() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Seeded from what the pre-paint script in index.html already decided.
  const [darkMode, setDarkMode] = useState(
    () => document.documentElement.classList.contains("dark"),
  );
  const location = useLocation();

  const toggleDark = () => {
    const next = !darkMode;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // Private mode or blocked storage — the toggle still works for this session.
    }
    setDarkMode(next);
  };

  // Resolve title — supports /refunds/:id
  const base = "/" + location.pathname.split("/")[1];
  const title = PAGE_TITLES[base] ?? "Refund Manager";

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Desktop sidebar */}
      <div className="hidden lg:flex lg:shrink-0">
        <Sidebar />
      </div>

      {/* Mobile sidebar sheet */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 z-50 flex w-64">
            <Sidebar mobile onClose={() => setSidebarOpen(false)} />
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-md p-1.5 text-muted-foreground hover:bg-secondary transition-colors"
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <h1 className="text-[15px] font-semibold text-foreground font-display">{title}</h1>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={toggleDark}
              className="rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              aria-pressed={darkMode}
            >
              {darkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              className="relative rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
              aria-label="Notifications"
            >
              <Bell size={16} />
              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
            </button>
          </div>
        </header>

        {/* Main content — overflow-y-auto for normal pages; tickets page needs h-full */}
        <main className="flex-1 overflow-y-auto min-h-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
