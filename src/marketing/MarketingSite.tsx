import { useRef } from "react";
import { CheckCircle2, Layers, Receipt, Scale, Star, Users } from "lucide-react";
import Nav from "./sections/Nav";
import Hero from "./sections/Hero";
import Proof from "./sections/Proof";
import FrameScroll from "./sections/FrameScroll";
import ZoomBridge from "./sections/ZoomBridge";
import Features from "./sections/Features";
import Showcase from "./sections/Showcase";
import Reviews from "./sections/Reviews";
import Security from "./sections/Security";
import Close from "./sections/Close";
import SupportLauncher from "./SupportLauncher";
import { clamp, onScroll } from "./lib/motion";
import "./marketing.css";
import { useEffect } from "react";

/** Thin reading-progress bar pinned to the top of the viewport. */
function ScrollProgress() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(
    () =>
      onScroll(({ y, max }) => {
        const bar = barRef.current;
        if (!bar) return;
        bar.style.transform = `scaleX(${clamp(max === 0 ? 0 : y / max).toFixed(4)})`;
      }),
    [],
  );

  return (
    <div className="fixed inset-x-0 top-0 z-[70] h-[2px]" aria-hidden="true">
      <div
        ref={barRef}
        className="h-full origin-left"
        style={{
          transform: "scaleX(0)",
          background: "linear-gradient(to right, var(--mk-indigo), var(--mk-cyan), var(--mk-violet))",
        }}
      />
    </div>
  );
}

/**
 * The public site.
 *
 * Section order is deliberate: dark hero → light proof → dark pinned lifecycle
 * → the character-zoom bridge back into light → platform → console showcase →
 * customers → dark security → dark close. Each dark/light swap happens through
 * a blend or a zoom rather than a hard cut.
 */
export default function MarketingSite() {
  // The console persists a theme class on <html>; the public site must look the
  // same to every visitor, so it is stripped while the marketing site is up.
  useEffect(() => {
    const root = document.documentElement;
    const had = root.classList.contains("dark");
    root.classList.remove("dark");
    return () => {
      if (had) root.classList.add("dark");
    };
  }, []);

  return (
    <div className="mk">
      <ScrollProgress />
      <Nav />
      <main>
        <Hero />
        <Proof />
        <FrameScroll />
        <ZoomBridge
          word="RESOLVED"
          apertureIndex={3}
          eyebrow="The platform"
          title="Everything the refund desk"
          titleAccent="actually needs."
          body="One queue, one ledger, one audit trail. No spreadsheet reconciliation at the end of the month, because there is nothing to reconcile."
          chips={[
            { icon: Receipt, label: "Charge-aware review" },
            { icon: Layers, label: "Partial approvals" },
            { icon: CheckCircle2, label: "Append-only trail" },
          ]}
        />
        <Features />
        <Showcase />
        <ZoomBridge
          word="PROOF"
          apertureIndex={2}
          height="150vh"
          hint="Nearly there"
          eyebrow="The receipts"
          title="Twelve hundred reviewers"
          titleAccent="work this queue daily."
          body="Across marketplaces, subscription businesses and DTC brands, on volumes from a hundred refunds a month to a hundred thousand."
          chips={[
            { icon: Star, label: "4.9 average rating" },
            { icon: Users, label: "120+ finance teams" },
            { icon: Scale, label: "99.98% ledger accuracy" },
          ]}
        />
        <Reviews />
        <Security />
        <Close />
      </main>
      {/* Support rides above every section, so it is reachable from anywhere
          on the page without scrolling back to a contact form. */}
      <SupportLauncher />
    </div>
  );
}
