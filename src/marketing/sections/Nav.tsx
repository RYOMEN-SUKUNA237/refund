import { useEffect, useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import { Logo } from "../art/Artwork";
import { onScroll, scrollToSection, useScrolledPast } from "../lib/motion";

/**
 * The public navigation.
 *
 * It deliberately contains no route to the operations console — the console is
 * reachable only by typing its hash. Adding a link here would defeat that.
 */

const LINKS = [
  { id: "platform", label: "Platform" },
  { id: "flow", label: "How it works" },
  { id: "reviews", label: "Customers" },
  { id: "security", label: "Security" },
] as const;

/**
 * True while a section marked `data-nav="night"` sits under the header strip.
 * Without this the bar renders a pale slab over the dark sections.
 */
function useNightBackdrop() {
  const [night, setNight] = useState(true);

  useEffect(() => {
    const PROBE = 36; // the header's centre line
    let nodes: HTMLElement[] = [];
    // Cache the candidates, but read the attribute every frame: the zoom bridge
    // flips from night to day part-way through its own pin.
    const refresh = () => {
      nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-nav]"));
    };
    refresh();

    const ro = new ResizeObserver(refresh);
    ro.observe(document.body);

    const stop = onScroll(() => {
      const over = nodes.some((n) => {
        if (n.dataset.nav !== "night") return false;
        const r = n.getBoundingClientRect();
        return r.top <= PROBE && r.bottom >= PROBE;
      });
      setNight((prev) => (prev === over ? prev : over));
    });

    return () => {
      stop();
      ro.disconnect();
    };
  }, []);

  return night;
}

export default function Nav() {
  const solid = useScrolledPast(28);
  const night = useNightBackdrop();
  const [open, setOpen] = useState(false);

  // The sheet is a full-screen overlay, so the page behind it must not scroll.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const go = (id: string) => {
    setOpen(false);
    // Let the sheet close before the scroll starts, or the two animations fight.
    window.setTimeout(() => scrollToSection(id), open ? 180 : 0);
  };

  return (
    <>
      <header
        className="fixed inset-x-0 top-0 z-50 transition-all duration-500"
        style={{
          background: solid
            ? night
              ? "rgba(7,13,28,0.72)"
              : "rgba(255,255,255,0.82)"
            : "transparent",
          borderBottom: `1px solid ${
            solid ? (night ? "rgba(255,255,255,0.10)" : "var(--mk-line)") : "transparent"
          }`,
          backdropFilter: solid ? "blur(14px)" : "none",
          color: night ? "var(--mk-night-ink)" : "var(--mk-ink)",
        }}
      >
        <nav
          className="mx-auto flex h-[68px] max-w-[var(--mk-shell)] items-center justify-between px-5 sm:px-8"
          aria-label="Main"
        >
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="flex items-center gap-2.5"
          >
            <Logo className="h-8 w-8" />
            <span className="mk-display text-[19px]">Meridian</span>
          </a>

          <div className="hidden items-center gap-1 md:flex">
            {LINKS.map((link) => (
              <button
                key={link.id}
                onClick={() => go(link.id)}
                className="relative rounded-full px-4 py-2 text-[14px] font-medium transition-colors"
                style={{ color: night ? "var(--mk-night-muted)" : "var(--mk-ink-soft)" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = night ? "#fff" : "var(--mk-ink)")}
                onMouseLeave={(e) =>
                  (e.currentTarget.style.color = night ? "var(--mk-night-muted)" : "var(--mk-ink-soft)")
                }
              >
                {link.label}
              </button>
            ))}
          </div>

          <div className="hidden items-center gap-3 md:flex">
            <a
              href="#/account"
              className="text-[14px] font-medium transition-colors"
              style={{ color: night ? "var(--mk-night-muted)" : "var(--mk-ink-soft)" }}
            >
              Sign in
            </a>
            <button onClick={() => go("contact")} className="mk-btn mk-btn-primary !py-2.5 !text-[13px]">
              Book a demo <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>

          <button
            onClick={() => setOpen(true)}
            className="rounded-full p-2.5 md:hidden"
            style={{
              border: `1px solid ${night ? "rgba(255,255,255,0.18)" : "var(--mk-line)"}`,
              background: night ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.7)",
            }}
            aria-label="Open menu"
            aria-expanded={open}
          >
            <Menu size={18} />
          </button>
        </nav>
      </header>

      {/* Mobile sheet */}
      <div
        className="fixed inset-0 z-[60] md:hidden"
        style={{
          pointerEvents: open ? "auto" : "none",
          visibility: open ? "visible" : "hidden",
        }}
        aria-hidden={!open}
      >
        <div
          onClick={() => setOpen(false)}
          className="absolute inset-0 bg-[color:var(--mk-night)] transition-opacity duration-500"
          style={{ opacity: open ? 0.55 : 0 }}
        />
        <div
          className="absolute inset-x-0 top-0 origin-top bg-white px-6 pb-10 pt-5 shadow-2xl transition-all duration-500"
          style={{
            transform: open ? "translateY(0)" : "translateY(-12%)",
            opacity: open ? 1 : 0,
            borderBottomLeftRadius: 28,
            borderBottomRightRadius: 28,
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Logo className="h-8 w-8" />
              <span className="mk-display text-[19px]">Meridian</span>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="rounded-full border border-[color:var(--mk-line)] p-2.5"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          </div>

          <div className="mt-8 flex flex-col">
            {LINKS.map((link, i) => (
              <button
                key={link.id}
                onClick={() => go(link.id)}
                className="border-b border-[color:var(--mk-line)] py-4 text-left mk-display text-[26px] transition-all duration-500"
                style={{
                  transform: open ? "translateY(0)" : "translateY(14px)",
                  opacity: open ? 1 : 0,
                  transitionDelay: `${90 + i * 60}ms`,
                }}
              >
                {link.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => go("contact")}
            className="mk-btn mk-btn-primary mt-8 w-full justify-center"
            style={{
              transform: open ? "translateY(0)" : "translateY(14px)",
              opacity: open ? 1 : 0,
              transition: "all 500ms cubic-bezier(0.16,1,0.3,1) 360ms",
            }}
          >
            Book a demo <ArrowRight size={16} aria-hidden="true" />
          </button>

          {/* Parity with the desktop bar, which offers the same two actions. */}
          <a
            href="#/account"
            onClick={() => setOpen(false)}
            className="mt-4 block w-full py-2 text-center text-[14px] font-medium text-[color:var(--mk-ink-soft)] transition-all duration-500"
            style={{
              transform: open ? "translateY(0)" : "translateY(14px)",
              opacity: open ? 1 : 0,
              transitionDelay: "420ms",
            }}
          >
            Sign in
          </a>
        </div>
      </div>
    </>
  );
}
