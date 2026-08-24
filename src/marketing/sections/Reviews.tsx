import { Quote, Star } from "lucide-react";
import { Portrait } from "../art/Artwork";
import { useParallax, useRevealGroup } from "../lib/motion";

interface Review {
  readonly quote: string;
  readonly name: string;
  readonly role: string;
  readonly company: string;
  readonly initials: string;
  readonly hue: number;
  readonly stars: number;
}

const FEATURED: Review = {
  quote:
    "We used to close the books twice — once from the payment processor, once from our own refund spreadsheet, and they never agreed. Meridian made that argument impossible. The dashboard is the ledger, so there is only one number to close.",
  name: "Amara Osei",
  role: "VP Finance",
  company: "Northwind Supply Co.",
  initials: "AO",
  hue: 258,
  stars: 5,
};

const REVIEWS: readonly Review[] = [
  {
    quote:
      "Partial approvals used to be a support ticket and three Slack messages. Now the reviewer sees exactly what is left refundable on the charge and it takes eleven seconds.",
    name: "Marcus Webb",
    role: "Head of Support",
    company: "Lumen Retail",
    initials: "MW",
    hue: 198,
    stars: 5,
  },
  {
    quote:
      "Our chargeback rate fell by more than half in one quarter. Not because of a model — because refunds stopped sitting in a queue for six days.",
    name: "Brigitte Fontaine",
    role: "Director of Payments",
    company: "Tidal Goods",
    initials: "BF",
    hue: 288,
    stars: 5,
  },
  {
    quote:
      "The audit trail answered our SOC 2 evidence request without an engineer writing a single query. Auditors asked for the export and that was the end of it.",
    name: "Kenji Tanaka",
    role: "Risk & Compliance",
    company: "Arcadia",
    initials: "KT",
    hue: 162,
    stars: 5,
  },
  {
    quote:
      "What sold me was what the product refuses to do. There is no button anywhere that edits a balance, so nobody can quietly fix a number at quarter end.",
    name: "Diana Whitmore",
    role: "Controller",
    company: "Nodeworks",
    initials: "DW",
    hue: 24,
    stars: 5,
  },
  {
    quote:
      "Onboarding took an afternoon. The mock adapter meant our team practised the whole approve-and-settle flow before a single live charge existed.",
    name: "Omar Farooq",
    role: "Operations Lead",
    company: "Gridline",
    initials: "OF",
    hue: 220,
    stars: 4,
  },
];

function Stars({ count }: { count: number }) {
  return (
    <div className="flex gap-0.5" aria-label={`${count} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          size={13}
          aria-hidden="true"
          className={i < count ? "text-[#F59E0B]" : "text-[color:var(--mk-line)]"}
          fill={i < count ? "#F59E0B" : "transparent"}
        />
      ))}
    </div>
  );
}

export default function Reviews() {
  const gridRef = useRevealGroup<HTMLDivElement>();
  const glowRef = useParallax<HTMLDivElement>(-0.06);

  return (
    <section id="reviews" className="relative overflow-hidden bg-[color:var(--mk-paper)] py-20 sm:py-28">
      <div
        ref={glowRef}
        className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[520px] w-[820px] -translate-x-1/2 opacity-70 blur-3xl"
        style={{
          background:
            "radial-gradient(50% 50% at 50% 50%, rgba(99,102,241,0.16), transparent 70%)",
        }}
      />

      <div className="mx-auto max-w-[var(--mk-shell)] px-5 sm:px-8">
        <div className="max-w-[46ch]">
          <p className="mk-eyebrow text-[color:var(--mk-indigo)]">Customers</p>
          <h2 className="mk-display mt-3 text-[clamp(2rem,4.6vw,3.2rem)]">
            Finance teams stopped
            <span className="mk-gradient-text"> arguing about numbers.</span>
          </h2>
        </div>

        {/* Featured quote */}
        <figure
          data-reveal="scale"
          data-shown="true"
          className="mk-card mk-glow-ring relative mt-12 overflow-hidden p-7 sm:p-10"
          style={{ background: "linear-gradient(150deg, #ffffff, #f4f6fd)" }}
        >
          <Quote
            size={90}
            className="pointer-events-none absolute -right-3 -top-3 text-[color:var(--mk-indigo)] opacity-[0.07]"
            aria-hidden="true"
          />
          <Stars count={FEATURED.stars} />
          <blockquote className="mk-display mt-5 max-w-[46ch] text-[clamp(1.15rem,2.4vw,1.7rem)] leading-[1.3]">
            “{FEATURED.quote}”
          </blockquote>
          <figcaption className="mt-7 flex items-center gap-3.5">
            <Portrait initials={FEATURED.initials} hue={FEATURED.hue} className="h-12 w-12 rounded-full" />
            <div>
              <p className="text-[14px] font-semibold">{FEATURED.name}</p>
              <p className="text-[12.5px] text-[color:var(--mk-muted)]">
                {FEATURED.role} · {FEATURED.company}
              </p>
            </div>
          </figcaption>
        </figure>

        {/* Supporting quotes */}
        <div ref={gridRef} className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {REVIEWS.map((r) => (
            <figure key={r.name} data-reveal className="mk-card mk-quote-card flex flex-col p-6">
              <Stars count={r.stars} />
              <blockquote className="mt-4 flex-1 text-[14px] leading-relaxed text-[color:var(--mk-ink-soft)]">
                “{r.quote}”
              </blockquote>
              <figcaption className="mt-6 flex items-center gap-3">
                <Portrait initials={r.initials} hue={r.hue} className="h-10 w-10 rounded-full" />
                <div>
                  <p className="text-[13px] font-semibold">{r.name}</p>
                  <p className="text-[11.5px] text-[color:var(--mk-muted)]">
                    {r.role} · {r.company}
                  </p>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-10 gap-y-4 rounded-2xl border border-[color:var(--mk-line)] bg-[color:var(--mk-paper-2)] px-6 py-5 text-center">
          {[
            ["4.9/5", "average rating"],
            ["1,180+", "refund desks"],
            ["47", "countries settled"],
            ["< 4 min", "median first response"],
          ].map(([value, label]) => (
            <div key={label}>
              <p className="mk-stat-number text-[20px]">{value}</p>
              <p className="text-[11.5px] text-[color:var(--mk-muted)]">{label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
