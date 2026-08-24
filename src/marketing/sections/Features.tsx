import {
  Calculator,
  FileClock,
  GitBranch,
  Globe2,
  MessageSquareText,
  ScanSearch,
  ShieldAlert,
  Split,
} from "lucide-react";
import { useRevealGroup } from "../lib/motion";

const FEATURES = [
  {
    icon: ScanSearch,
    title: "Charge-aware review",
    body: "Every request opens with the original charge, the customer's history, and every prior refund already attached. No tab-hopping to decide.",
  },
  {
    icon: Split,
    title: "Full or partial approvals",
    body: "Approve part of a charge and the remainder stays refundable — the amount box is capped by what is actually left, not by trust.",
  },
  {
    icon: GitBranch,
    title: "Enforced state machine",
    body: "Requested, under review, approved, processing, settled. Illegal jumps are refused in one place rather than guarded at ten call sites.",
  },
  {
    icon: FileClock,
    title: "Append-only audit trail",
    body: "Every transition records actor, timestamp, both states and an optional note. Entries are never edited and never deleted.",
  },
  {
    icon: ShieldAlert,
    title: "Anomaly signals",
    body: "Customers with unusual refund rates are surfaced for a human to look at. Meridian flags; it never auto-blocks a shopper.",
  },
  {
    icon: MessageSquareText,
    title: "Tickets on the record",
    body: "Support threads link to the refund they concern, so the conversation and the decision live in the same place.",
  },
  {
    icon: Globe2,
    title: "Multi-currency, integer-safe",
    body: "Amounts are integers in minor units with an explicit currency. No floating point ever touches money, so nothing drifts by a cent.",
  },
  {
    icon: Calculator,
    title: "Derived balances",
    body: "Gross, refunded and net are summed from settled records on read. There is no API in Meridian that can set a balance directly.",
  },
] as const;

export default function Features() {
  const gridRef = useRevealGroup<HTMLDivElement>();

  return (
    <section id="platform" className="relative bg-[color:var(--mk-paper)] py-20 sm:py-28">
      <div className="mx-auto max-w-[var(--mk-shell)] px-5 sm:px-8">
        <div
          ref={gridRef}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {FEATURES.map((f, i) => (
            <article
              key={f.title}
              data-reveal
              className={`mk-card group p-6 ${i === 0 ? "sm:col-span-2" : ""}`}
            >
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl transition-colors duration-500 group-hover:scale-105"
                style={{
                  background:
                    "linear-gradient(140deg, rgba(79,70,229,0.14), rgba(34,211,238,0.14))",
                }}
              >
                <f.icon size={19} className="text-[color:var(--mk-indigo)]" aria-hidden="true" />
              </div>
              <h3 className="mk-display mt-4 text-[17px]">{f.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[color:var(--mk-muted)]">
                {f.body}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
