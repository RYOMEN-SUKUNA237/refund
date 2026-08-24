import { PartnerMark } from "../art/Artwork";
import { useCountUp, useRevealGroup } from "../lib/motion";

const PARTNERS = [
  { name: "Northwind", glyph: "orbit" },
  { name: "Lumen Retail", glyph: "prism" },
  { name: "Tidal Goods", glyph: "wave" },
  { name: "Arcadia", glyph: "arc" },
  { name: "Nodeworks", glyph: "node" },
  { name: "Gridline", glyph: "grid" },
] as const;

interface Stat {
  readonly value: number;
  readonly suffix: string;
  readonly decimals?: number;
  readonly label: string;
  readonly detail: string;
}

const STATS: readonly Stat[] = [
  { value: 4.2, suffix: "M", decimals: 1, label: "Refunds settled", detail: "across the network last year" },
  { value: 61, suffix: "%", label: "Fewer chargebacks", detail: "when refunds resolve inside 48 hours" },
  { value: 2.0, suffix: "d", decimals: 1, label: "Median resolution", detail: "from request to settled funds" },
  { value: 99.98, suffix: "%", decimals: 2, label: "Ledger accuracy", detail: "totals derived, never overwritten" },
];

function StatBlock({ stat }: { stat: Stat }) {
  const { ref, display } = useCountUp(stat.value);
  return (
    <div data-reveal className="px-2 py-6 text-center sm:px-6">
      <p className="mk-stat-number text-[clamp(2rem,4.4vw,2.9rem)] text-[color:var(--mk-ink)]">
        <span ref={ref}>{display.toFixed(stat.decimals ?? 0)}</span>
        <span className="mk-gradient-text">{stat.suffix}</span>
      </p>
      <p className="mt-2 text-[13.5px] font-semibold text-[color:var(--mk-ink)]">{stat.label}</p>
      <p className="mt-1 text-[12.5px] leading-relaxed text-[color:var(--mk-muted)]">{stat.detail}</p>
    </div>
  );
}

export default function Proof() {
  const groupRef = useRevealGroup<HTMLDivElement>();

  return (
    <section id="proof" className="relative bg-[color:var(--mk-paper)] py-16 sm:py-20">
      <div className="mx-auto max-w-[var(--mk-shell)] px-5 sm:px-8">
        <p className="text-center mk-eyebrow text-[color:var(--mk-muted)]">
          Trusted by finance and support teams at
        </p>
      </div>

      {/* Edge-to-edge marquee, masked so it fades instead of clipping. */}
      <div
        className="relative mt-7 overflow-hidden text-[color:var(--mk-ink)]"
        style={{
          maskImage:
            "linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)",
          WebkitMaskImage:
            "linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)",
        }}
      >
        <div className="mk-marquee">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex shrink-0" aria-hidden={copy === 1}>
              {PARTNERS.map((p) => (
                <PartnerMark key={`${copy}-${p.name}`} name={p.name} glyph={p.glyph} />
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="mx-auto mt-14 max-w-[var(--mk-shell)] px-5 sm:px-8">
        <div className="mk-rule" />
        <div ref={groupRef} className="grid grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-[var(--mk-line)]">
          {STATS.map((stat) => (
            <StatBlock key={stat.label} stat={stat} />
          ))}
        </div>
        <div className="mk-rule" />
      </div>
    </section>
  );
}
