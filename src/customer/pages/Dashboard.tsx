import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CircleDot, Plus, Receipt, Wallet } from "lucide-react";
import { provider } from "@/lib/providers";
import { useSession } from "@/lib/auth";
import {
  procedureProgress,
  refundedForCharge,
  sumCharges,
  sumRefunds,
} from "@/lib/derive";
import { formatMinorUnits } from "@/lib/utils/money";
import { REASON_LABELS } from "@/lib/reasons";
import StatusPill from "@/components/ui/StatusPill";
import EmptyState from "@/components/ui/EmptyState";
import { CardSkeleton } from "@/components/ui/LoadingSkeleton";
import type {
  Charge,
  Customer,
  RefundRequest,
  RefundTransaction,
} from "@/lib/providers/types";

/**
 * The customer's home.
 *
 * Same rule as the console: every figure here is summed from records on read.
 * "Total refunded" is the sum of that customer's settled refund transactions —
 * there is no stored balance to disagree with it.
 */
export default function Dashboard() {
  const { user } = useSession();
  const [loading, setLoading] = useState(true);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [charges, setCharges] = useState<readonly Charge[]>([]);
  const [requests, setRequests] = useState<readonly RefundRequest[]>([]);
  const [transactions, setTransactions] = useState<readonly RefundTransaction[]>([]);

  useEffect(() => {
    const customerId = user?.customerId;
    if (!customerId) return;
    let alive = true;

    Promise.all([
      provider.getCustomer(customerId),
      provider.listCharges({ customerId }),
      provider.listRefundRequests({ customerId }),
      provider.listRefundTransactions(),
    ])
      .then(([c, ch, rr, tx]) => {
        if (!alive) return;
        setCustomer(c);
        setCharges(ch);
        setRequests(rr);
        // Only this customer's ledger rows reach the totals below.
        const mine = new Set(ch.map((charge) => charge.id));
        setTransactions(tx.filter((t) => mine.has(t.chargeId)));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [user?.customerId]);

  if (loading) {
    return (
      <div className="space-y-5">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const currency = charges[0]?.amount.currency ?? "USD";
  const spent = sumCharges(charges.filter((c) => c.status !== "failed" && c.status !== "pending"));
  const refunded = sumRefunds(transactions.filter((t) => t.settledAt !== null));
  const open = requests.filter(
    (r) => r.status !== "succeeded" && r.status !== "declined" && r.status !== "failed",
  );

  // What the customer personally still has to do, across every open request.
  const todo = open
    .map((r) => ({ request: r, step: procedureProgress(r).nextForCustomer }))
    .filter((x) => x.step !== null);

  return (
    <div className="space-y-7">
      <header>
        <h1 className="font-display text-[24px] font-bold tracking-tight text-foreground">
          Hello, {customer?.name?.split(" ")[0] ?? "there"}
        </h1>
        <p className="mt-1 text-[14px] text-muted-foreground">
          {open.length === 0
            ? "You have no refunds in progress."
            : `You have ${open.length} refund${open.length === 1 ? "" : "s"} in progress.`}
        </p>
      </header>

      {/* Derived figures — sums over this customer's own records. */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Paid" value={formatMinorUnits(spent, currency)} icon={Wallet} />
        <Stat label="Refunded" value={formatMinorUnits(refunded, currency)} icon={Receipt} />
        <Stat label="Requests" value={String(requests.length)} icon={CircleDot} />
      </div>

      {todo.length > 0 && (
        <section className="rounded-xl border border-primary/30 bg-primary/[0.04] p-5">
          <h2 className="text-[14px] font-semibold text-foreground">Waiting on you</h2>
          <ul className="mt-3 space-y-2.5">
            {todo.map(({ request, step }) => (
              <li key={request.id} className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-medium text-foreground">{step!.title}</p>
                  <p className="text-[12.5px] text-muted-foreground">{step!.detail}</p>
                </div>
                <Link
                  to={`/requests/${request.id}`}
                  className="shrink-0 whitespace-nowrap rounded-lg bg-primary px-3 py-1.5 text-[12.5px] font-semibold text-primary-foreground"
                >
                  Open
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-foreground">Your refund requests</h2>
          <Link
            to="/requests/new"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Plus size={14} aria-hidden="true" />
            New request
          </Link>
        </div>

        {requests.length === 0 ? (
          <div className="rounded-xl border border-border bg-card">
            <EmptyState
              icon={Receipt}
              title="No refund requests yet"
              description="When you ask for money back on an order, it appears here with every step you need to complete."
              action={
                <Link
                  to="/requests/new"
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-[13px] font-semibold text-primary-foreground"
                >
                  Start a request
                </Link>
              }
            />
          </div>
        ) : (
          <ul className="space-y-3">
            {requests.map((request) => {
              const progress = procedureProgress(request);
              return (
                <li key={request.id}>
                  <Link
                    to={`/requests/${request.id}`}
                    className="block rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[12.5px] text-primary">{request.id}</span>
                          <StatusPill status={request.status} size="sm" />
                        </div>
                        <p className="mt-1.5 text-[14px] font-medium text-foreground">
                          {REASON_LABELS[request.reason]}
                        </p>
                        {request.customerNote && (
                          <p className="mt-0.5 line-clamp-1 text-[12.5px] text-muted-foreground">
                            {request.customerNote}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-[15px] font-semibold text-foreground">
                          {formatMinorUnits(
                            request.approvedAmount?.amountMinor ?? request.requestedAmount.amountMinor,
                            request.requestedAmount.currency,
                          )}
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {request.approvedAmount ? "approved" : "requested"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-[width] duration-500"
                          style={{ width: `${progress.percent}%` }}
                        />
                      </div>
                      <span className="shrink-0 text-[11.5px] tabular-nums text-muted-foreground">
                        {progress.done}/{progress.total} steps
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-[15px] font-semibold text-foreground">Transaction history</h2>
        {charges.length === 0 ? (
          <div className="rounded-xl border border-border bg-card">
            <EmptyState
              icon={Wallet}
              title="No transactions yet"
              description="Orders placed with this store will show here, together with anything refunded against them."
            />
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {charges.map((charge) => {
              const back = refundedForCharge(charge.id, transactions);
              return (
                <div
                  key={charge.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-foreground">{charge.description}</p>
                    <p className="text-[12px] text-muted-foreground">
                      <span className="font-mono">{charge.id}</span> ·{" "}
                      {new Date(charge.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    {back > 0 && (
                      <span className="font-mono text-[12.5px] text-emerald-600 dark:text-emerald-400">
                        −{formatMinorUnits(back, charge.amount.currency)} refunded
                      </span>
                    )}
                    <StatusPill status={charge.status} size="sm" />
                    <span className="font-mono text-[14px] font-semibold tabular-nums text-foreground">
                      {formatMinorUnits(charge.amount.amountMinor, charge.amount.currency)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: typeof Wallet;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <Icon size={15} className="text-muted-foreground" aria-hidden="true" />
      </div>
      <p className="mt-2 font-display text-[22px] font-bold tabular-nums text-foreground">{value}</p>
    </div>
  );
}
