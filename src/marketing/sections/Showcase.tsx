import { useRef, useState } from "react";
import { PhoneMock } from "../art/Artwork";
import { clamp, dwell, easeOutCubic, mapRange, usePinProgress } from "../lib/motion";

/**
 * Horizontal showcase.
 *
 * The section is tall; the viewport pins and the track slides sideways as you
 * scroll down, so vertical input drives horizontal travel. The track is also a
 * real overflow container, which means keyboard and touch users can pan it
 * directly if they never trigger the pin at all.
 */

function QueueMock() {
  const rows = [
    { id: "rr_015", name: "Layla Hassan", amount: "$119.00", tone: "#F59E0B", label: "Requested" },
    { id: "rr_014", name: "Marcus Webb", amount: "$225.00", tone: "#0EA5E9", label: "In review" },
    { id: "rr_013", name: "Ethan Blackwell", amount: "$155.00", tone: "#F59E0B", label: "Requested" },
    { id: "rr_011", name: "Kenji Tanaka", amount: "$237.00", tone: "#10B981", label: "Settled" },
    { id: "rr_009", name: "Ivan Petrov", amount: "$82.00", tone: "#10B981", label: "Settled" },
  ];
  return (
    <div className="flex h-full flex-col gap-2.5 p-5 sm:p-7">
      {/* Nowrap keeps the chip row one line high; two lines here pushed the
          last table row out of the panel on a phone. */}
      <div className="flex gap-2">
        {["10 Needs action", "3 Processing", "25 Total"].map((chip, i) => (
          <span
            key={chip}
            className="whitespace-nowrap rounded-lg border border-[color:var(--mk-line)] px-2.5 py-1.5 text-[11px] font-medium sm:px-3 sm:text-[11.5px]"
            style={{ color: i === 0 ? "#B45309" : i === 1 ? "#6D28D9" : "var(--mk-ink)" }}
          >
            {chip}
          </span>
        ))}
      </div>
      <div data-stagger className="mt-1 overflow-hidden rounded-xl border border-[color:var(--mk-line)]">
        {rows.map((r, i) => (
          <div
            key={r.id}
            className="grid grid-cols-[64px_1fr_84px] items-center gap-2 border-b border-[color:var(--mk-line)] px-3 py-2.5 text-[11.5px] last:border-0 sm:grid-cols-[68px_1fr_74px_84px]"
            style={{ background: i % 2 ? "var(--mk-paper-2)" : "var(--mk-paper)" }}
          >
            <span className="font-mono text-[color:var(--mk-indigo)]">{r.id}</span>
            {/* The name is the first thing to go on a phone: a two-character
                stub is worse than no column at all. */}
            <span className="hidden truncate text-[color:var(--mk-ink)] sm:block">{r.name}</span>
            <span className="text-right font-mono font-semibold">{r.amount}</span>
            <span
              className="justify-self-end rounded-full px-2 py-0.5 text-[10.5px] font-medium"
              style={{ background: `${r.tone}1f`, color: r.tone }}
            >
              {r.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AnalyticsMock() {
  const bars = [64, 88, 52, 96, 74, 108, 82];
  return (
    <div className="flex h-full flex-col p-5 sm:p-7">
      <p className="text-[12px] font-semibold">Refunds settled by month</p>
      <p className="text-[11px] text-[color:var(--mk-muted)]">
        Summed from settled refund transactions
      </p>
      <div className="mt-5 flex flex-1 items-end gap-2.5">
        {bars.map((h, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-2">
            <div
              data-grow
              className="w-full rounded-t-md"
              style={{
                height: `${h}px`,
                background:
                  i === 5
                    ? "linear-gradient(to top, var(--mk-indigo), var(--mk-cyan))"
                    : "linear-gradient(to top, #dbe3f7, #eef2ff)",
              }}
            />
            <span className="text-[9.5px] text-[color:var(--mk-muted)]">
              {["Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep"][i]}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          ["Median", "2.0d"],
          ["Under 24h", "38%"],
          ["Reopened", "1.2%"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-[color:var(--mk-paper-2)] px-3 py-2">
            <p className="text-[10px] text-[color:var(--mk-muted)]">{k}</p>
            <p className="font-mono text-[14px] font-semibold">{v}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function TrailMock() {
  const entries = [
    { who: "Brigitte Fontaine", move: "→ requested", tone: "#94A3B8", note: "Skin irritation complaint" },
    { who: "Store Team", move: "requested → under review", tone: "#0EA5E9", note: "Picked up for review" },
    { who: "Store Team", move: "under review → approved", tone: "#6366F1", note: "Within window, full refund" },
    { who: "Payment System", move: "approved → processing", tone: "#A855F7", note: null },
    { who: "Payment Provider", move: "processing → succeeded", tone: "#10B981", note: "re_001 settled" },
  ];
  return (
    <div className="flex h-full flex-col p-5 sm:p-7">
      <p className="text-[12px] font-semibold">Activity log · rr_001</p>
      <p className="text-[11px] text-[color:var(--mk-muted)]">Append-only. Nothing here can be edited.</p>
      <ol data-stagger className="mt-4 space-y-2.5 border-l border-[color:var(--mk-line)] pl-4">
        {entries.map((e, i) => (
          <li key={i} className="relative">
            <span
              className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white"
              style={{ background: e.tone }}
            />
            <p className="text-[11.5px]">
              <span className="font-semibold">{e.who}</span>{" "}
              <span className="text-[color:var(--mk-muted)]">{e.move}</span>
            </p>
            {e.note && <p className="text-[10.5px] text-[color:var(--mk-muted)]">{e.note}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function CustomerMock() {
  return (
    <div className="flex h-full items-center gap-5 px-6 sm:px-8">
      {/* Phone plus copy needs about 480px; below that the copy wins. */}
      <PhoneMock className="hidden h-[290px] shrink-0 sm:block" />
      <div className="min-w-0">
        <p className="text-[12px] font-semibold">What the shopper sees</p>
        <ul data-stagger className="mt-3 space-y-2.5">
          {[
            ["Request received", "We have your request and the original charge."],
            ["Under review", "A person is looking at it — no black box."],
            ["Money on the way", "Settled to the original payment method."],
          ].map(([title, body]) => (
            <li key={title} className="rounded-lg bg-[color:var(--mk-paper-2)] px-3 py-2.5">
              <p className="text-[11.5px] font-semibold">{title}</p>
              <p className="text-[11px] leading-relaxed text-[color:var(--mk-muted)]">{body}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const PANELS = [
  {
    kicker: "Queue",
    title: "Triage without tab-hopping",
    body: "Filter, sort, and act. The row drawer carries the charge, the customer and the remaining refundable amount.",
    Mock: QueueMock,
  },
  {
    kicker: "Analytics",
    title: "Where the money actually goes",
    body: "Refunds settled by month, reason mix, and time-to-resolution — all summed from the same settled records.",
    Mock: AnalyticsMock,
  },
  {
    kicker: "Audit",
    title: "A trail you can hand to a regulator",
    body: "Actor, timestamp, from-state, to-state, note. Filterable by person or entity, and impossible to rewrite.",
    Mock: TrailMock,
  },
  {
    kicker: "Customer",
    title: "The other end of the same record",
    body: "Every status your team sets is the status the shopper is told. One record, two audiences, no reconciliation.",
    Mock: CustomerMock,
  },
] as const;

export default function Showcase() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const countRef = useRef<HTMLSpanElement | null>(null);
  const [focused, setFocused] = useState(0);

  const pinRef = usePinProgress<HTMLElement>((p) => {
    const track = trackRef.current;
    if (track) {
      // Measure against the scroll viewport, not the track: the track is
      // `width: max-content`, so its own scrollWidth and clientWidth are equal
      // and the difference is always zero.
      const viewport = track.parentElement;
      const distance = Math.max(0, track.scrollWidth - (viewport?.clientWidth ?? 0));
      // Hold at each end so the first and last panel are readable at rest, and
      // dwell on every panel in between: the track settles on a screen, waits,
      // then slides to the next instead of gliding past all four.
      const eased = clamp(mapRange(p, 0.04, 0.96, 0, 1));
      track.style.transform = `translate3d(${-(distance * dwell(eased, PANELS.length)).toFixed(2)}px, 0, 0)`;

      // Focus pass: whichever panel is nearest the middle of the viewport comes
      // forward, sharpens and saturates; the rest fall back into the page.
      const mid = window.innerWidth / 2;
      let best = 0;
      let bestDistance = Infinity;
      const panels = Array.from(track.children) as HTMLElement[];
      panels.forEach((panel, i) => {
        const rect = panel.getBoundingClientRect();
        const centre = rect.left + rect.width / 2;
        const offset = (centre - mid) / window.innerWidth;
        const near = clamp(1 - Math.abs(offset) * 1.9);
        const lift = easeOutCubic(near);
        panel.style.transform = `perspective(1600px) rotateY(${(-offset * 15).toFixed(2)}deg) scale(${(
          0.86 +
          lift * 0.14
        ).toFixed(4)}) translateZ(0)`;
        panel.style.opacity = String(0.42 + lift * 0.58);
        // Opacity and transform only. Writing `filter: blur()` and a large
        // `box-shadow` every frame forced a repaint of each panel per tick,
        // which is what made this section stutter.
        panel.style.filter = `saturate(${(0.4 + lift * 0.6).toFixed(2)})`;
        const distance = Math.abs(offset);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = i;
        }
        // Latch, don't toggle: contents animate in the first time a panel
        // reaches the middle and stay put once it slides away again.
        if (distance < 0.16) panel.dataset.seen = "true";
      });

      setFocused((prev) => (prev === best ? prev : best));
      if (countRef.current) {
        countRef.current.textContent = `0${best + 1} / 0${PANELS.length}`;
      }
    }
    if (progressRef.current) {
      progressRef.current.style.transform = `scaleX(${clamp(p).toFixed(3)})`;
    }
  });

  return (
    <section ref={pinRef} className="relative bg-[color:var(--mk-paper-2)]" style={{ height: "250vh" }}>
      <div className="mk-pin flex-col justify-center">
        <div className="mx-auto w-full max-w-[var(--mk-shell)] px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mk-eyebrow text-[color:var(--mk-indigo)]">Inside the console</p>
              <h2 className="mk-display mt-3 text-[clamp(1.9rem,4.4vw,3rem)]">
                Four screens your team lives in.
              </h2>
            </div>
            <div className="flex items-center gap-4">
              <span
                ref={countRef}
                className="mk-stat-number text-[13px] tabular-nums text-[color:var(--mk-indigo)]"
              >
                01 / 04
              </span>
              <p className="max-w-[28ch] text-[13.5px] leading-relaxed text-[color:var(--mk-muted)]">
                Keep scrolling — the track moves sideways and stops on each screen.
              </p>
            </div>
          </div>

          <div className="mt-6 h-[3px] w-full overflow-hidden rounded-full bg-[color:var(--mk-line)]">
            <div
              ref={progressRef}
              className="h-full origin-left rounded-full"
              style={{
                transform: "scaleX(0)",
                background: "linear-gradient(to right, var(--mk-indigo), var(--mk-cyan))",
              }}
            />
          </div>
        </div>

        <div className="mt-6 w-full overflow-x-auto pb-2 sm:mt-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div
            ref={trackRef}
            className="flex gap-5 will-change-transform"
            style={{
              width: "max-content",
              // Half a viewport of lead-in and lead-out, so panel one starts
              // centred and each dwell stop lands a panel in the middle of the
              // screen rather than off to one side.
              paddingInline: "max(20px, calc(50vw - min(43vw, 280px)))",
            }}
          >
            {PANELS.map(({ kicker, title, body, Mock }, i) => (
              <article
                key={kicker}
                data-panel
                data-focus={i === focused}
                className="mk-panel w-[min(86vw,560px)] shrink-0 overflow-hidden rounded-[24px] border border-[color:var(--mk-line)] bg-white"
                aria-current={i === focused ? "true" : undefined}
              >
                <div className="border-b border-[color:var(--mk-line)] px-6 py-5">
                  <p className="mk-eyebrow text-[color:var(--mk-indigo)]">{kicker}</p>
                  <h3 className="mk-display mt-2 text-[19px]">{title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--mk-muted)]">{body}</p>
                </div>
                <div className="h-[292px] bg-[color:var(--mk-paper)] sm:h-[336px]">
                  <Mock />
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
