import { ArrowRight, ChevronDown, PlayCircle, ShieldCheck } from "lucide-react";
import { HeroScene } from "../art/HeroScene";
import { scrollToSection } from "../lib/motion";

/**
 * The hero.
 *
 * Deliberately still. There is no pin, no parallax and nothing scroll-linked
 * here — the scene image is the background, the copy sits on it, and the whole
 * thing scrolls away like any other section. Scroll-driven motion on the first
 * screen only ever fought the reader: the page has to react before they have
 * decided what they are looking at, and any lag in that reaction reads as the
 * page being broken. The effects start one section down, once there is
 * something to say.
 */
export default function Hero() {
  return (
    <section
      id="top"
      data-nav="night"
      className="mk-night relative isolate overflow-hidden pb-28 pt-[136px] sm:pb-32 sm:pt-[156px] lg:pb-40"
    >
      {/* The picture, full bleed behind everything. */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        {/* A portrait viewport crops the landscape composition down to one
            console, which then sits under the copy as readable detail rather
            than background. Softening it on phones settles it back down. */}
        <HeroScene className="h-full w-full blur-[3px] sm:blur-none" />
      </div>

      {/* Scrim: the image is busy and the copy has to stay readable on it.
          Two passes — a vertical one that seats the frame into the section,
          and a radial one that sinks the middle so the headline is never
          fighting the console art behind it. */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "linear-gradient(180deg, rgba(5,7,15,0.72) 0%, rgba(5,7,15,0.3) 32%, rgba(5,7,15,0.5) 72%, var(--mk-night) 100%)",
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(56% 44% at 50% 47%, rgba(5,7,15,0.82) 0%, rgba(5,7,15,0.55) 46%, rgba(5,7,15,0) 76%)",
        }}
        aria-hidden="true"
      />

      <div className="mx-auto max-w-[var(--mk-shell)] px-5 text-center sm:px-8">
        <div
          data-reveal
          data-shown="true"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1.5 backdrop-blur-sm"
        >
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[color:var(--mk-mint)] opacity-70" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[color:var(--mk-mint)]" />
          </span>
          <span className="mk-eyebrow text-[color:var(--mk-night-muted)]">
            Now settling in 47 countries
          </span>
        </div>

        <h1 className="mk-display mx-auto mt-6 max-w-[16ch] text-[clamp(2.6rem,7vw,5.2rem)] drop-shadow-[0_10px_40px_rgba(2,6,23,0.85)]">
          Refunds, resolved
          <br />
          <span className="mk-gradient-text">before they escalate.</span>
        </h1>

        <p className="mx-auto mt-6 max-w-[58ch] text-[16.5px] leading-relaxed text-[color:var(--mk-night-muted)]">
          Meridian is the refund and dispute layer for modern commerce. Review every
          request against the original charge, approve in full or in part, and watch
          your balances recompute from the ledger — never from a number somebody typed.
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <button onClick={() => scrollToSection("contact")} className="mk-btn mk-btn-primary">
            Book a demo <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button onClick={() => scrollToSection("flow")} className="mk-btn mk-btn-night">
            <PlayCircle size={16} aria-hidden="true" /> See the flow
          </button>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-7 gap-y-3 text-[12.5px] text-[color:var(--mk-night-muted)]">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={15} className="text-[color:var(--mk-cyan)]" aria-hidden="true" />
            PCI-DSS Level 1
          </span>
          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={15} className="text-[color:var(--mk-cyan)]" aria-hidden="true" />
            SOC 2 Type II
          </span>
          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={15} className="text-[color:var(--mk-cyan)]" aria-hidden="true" />
            Funds never held
          </span>
        </div>

        {/* Readouts pulled off the image and made legible. */}
        <div className="mt-14 hidden items-stretch justify-center gap-4 lg:flex">
          <div className="mk-card-night flex w-[248px] items-center gap-3 p-4 text-left backdrop-blur-md">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--mk-mint)]/20">
              <ShieldCheck size={15} className="text-[color:var(--mk-mint)]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[12.5px] font-semibold text-white">Refund approved</p>
              <p className="text-[11px] text-[color:var(--mk-night-muted)]">rr_014 · $225.00</p>
            </div>
          </div>

          <div className="mk-card-night w-[248px] p-4 text-left backdrop-blur-md">
            <div className="flex items-baseline justify-between gap-3">
              <p className="mk-eyebrow text-[color:var(--mk-night-muted)]">Net revenue</p>
              <p className="mk-stat-number text-[17px] text-white">$6,147.94</p>
            </div>
            <div className="mt-3 flex h-8 items-end gap-1.5">
              {[38, 62, 44, 78, 56, 92, 70].map((h, i) => (
                <span
                  key={i}
                  className="flex-1 rounded-sm"
                  style={{
                    height: `${h}%`,
                    background:
                      i === 5
                        ? "linear-gradient(to top, var(--mk-cyan), var(--mk-indigo-soft))"
                        : "rgba(255,255,255,0.16)",
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <button
        onClick={() => scrollToSection("proof")}
        className="mk-scroll-hint mx-auto mt-16 flex flex-col items-center gap-1.5 text-[color:var(--mk-night-muted)]"
        aria-label="Scroll to next section"
      >
        <span className="mk-eyebrow">Scroll</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
    </section>
  );
}
