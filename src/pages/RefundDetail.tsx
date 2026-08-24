import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Pencil, RefreshCw, XCircle } from "lucide-react";
import { provider } from "@/lib/providers";
import { formatMinorUnits } from "@/lib/utils/money";
import { REASON_LABELS } from "@/lib/reasons";
import { formatDateTime, formatRelative } from "@/lib/utils/dates";
import { Skeleton } from "@/components/ui/LoadingSkeleton";
import StatusPill from "@/components/ui/StatusPill";
import EditRefundPanel from "@/components/refunds/EditRefundPanel";
import type { RefundRequest, Charge, Customer, ActivityLogEntry, RefundTransaction } from "@/lib/providers/types";
import { asRefundRequestId } from "@/lib/providers/types";

/** The transitions this screen can initiate, or null when idle. */
type PendingAction = "retry" | "succeeded" | "failed" | null;

export default function RefundDetail() {
  const { id } = useParams<{ id: string }>();
  const [request, setRequest] = useState<RefundRequest | null>(null);
  const [charge, setCharge] = useState<Charge | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [activity, setActivity] = useState<readonly ActivityLogEntry[]>([]);
  const [transaction, setTransaction] = useState<RefundTransaction | null>(null);
  const [allTransactions, setAllTransactions] = useState<readonly RefundTransaction[]>([]);
  const [editing, setEditing] = useState(false);
  const [customerRefunds, setCustomerRefunds] = useState<RefundRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    async function load() {
      const req = await provider.getRefundRequest(asRefundRequestId(id!));
      setRequest(req);
      if (!req) { setLoading(false); return; }

      const [ch, cust, log, txns, custRefunds] = await Promise.all([
        provider.getCharge(req.chargeId),
        provider.getCustomer(req.customerId),
        provider.listActivityLog({ entityId: req.id }),
        provider.listRefundTransactions(),
        provider.listRefundRequests({ customerId: req.customerId }),
      ]);

      setCharge(ch);
      setCustomer(cust);
      setActivity(log);
      setTransaction(txns.find((t) => t.refundRequestId === req.id) ?? null);
      setAllTransactions(txns);
      setCustomerRefunds(custRefunds.filter((r) => r.id !== req.id));
      setLoading(false);
    }
    load();
  }, [id]);

  /** Re-reads the records a transition can touch: status, trail, and money. */
  const refreshAfterTransition = async (updated: RefundRequest) => {
    setRequest(updated);
    const [log, txns] = await Promise.all([
      provider.listActivityLog({ entityId: updated.id }),
      provider.listRefundTransactions(),
    ]);
    setActivity(log);
    setTransaction(txns.find((t) => t.refundRequestId === updated.id) ?? null);
    setAllTransactions(txns);
  };

  const runAction = async (kind: Exclude<PendingAction, null>) => {
    if (!request) return;
    setPendingAction(kind);
    setActionError(null);
    try {
      const updated =
        kind === "retry"
          ? await provider.retryRefund(request.id, "Store Team")
          : await provider.settleRefund(request.id, kind);
      await refreshAfterTransition(updated);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "That transition was refused.");
    } finally {
      setPendingAction(null);
    }
  };

  if (loading) {
    return (
      <div className="p-6 lg:p-8 space-y-5 max-w-4xl">
        <Skeleton className="h-6 w-32" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (!request) {
    return (
      <div className="p-6 lg:p-8">
        <Link to="/refunds" className="flex items-center gap-2 text-[13px] text-primary hover:underline mb-6">
          <ArrowLeft size={14} /> Back to queue
        </Link>
        <p className="text-muted-foreground">Refund request not found.</p>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <Link to="/refunds" className="flex items-center gap-2 text-[13px] text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft size={14} /> Refund Queue
        </Link>
        {!editing && (
          <button
            onClick={() => setEditing(true)}
            className="mr-auto ml-4 flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <Pencil size={13} aria-hidden="true" />
            Edit request
          </button>
        )}
        {request.status === "failed" && (
          <button
            onClick={() => runAction("retry")}
            disabled={pendingAction !== null}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={pendingAction === "retry" ? "animate-spin" : ""} aria-hidden="true" />
            {pendingAction === "retry" ? "Retrying…" : "Retry refund"}
          </button>
        )}

        {request.status === "processing" && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => runAction("failed")}
              disabled={pendingAction !== null}
              className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-[13px] font-semibold text-foreground hover:bg-secondary transition-colors disabled:opacity-50"
            >
              <XCircle size={14} aria-hidden="true" />
              {pendingAction === "failed" ? "Recording…" : "Record failure"}
            </button>
            <button
              onClick={() => runAction("succeeded")}
              disabled={pendingAction !== null}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              <CheckCircle2 size={14} aria-hidden="true" />
              {pendingAction === "succeeded" ? "Settling…" : "Record settlement"}
            </button>
          </div>
        )}
      </div>

      {editing && (
        <section className="rounded-xl border border-primary/40 bg-card p-5">
          <h2 className="mb-4 text-[15px] font-semibold text-foreground">Edit refund request</h2>
          <EditRefundPanel
            request={request}
            charge={charge}
            transactions={allTransactions}
            onSaved={refreshAfterTransition}
            onClose={() => setEditing(false)}
          />
        </section>
      )}

      {request.status === "processing" && (
        <p className="text-[11px] text-muted-foreground">
          These two stand in for the provider webhook while the app runs on the mock adapter.
          Recording a settlement writes the refund transaction; totals recompute from it.
        </p>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-400"
        >
          {actionError}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-[17px] font-bold font-display text-foreground">{request.id}</h1>
            <StatusPill status={request.status} />
          </div>
          <p className="text-[13px] text-muted-foreground mt-1">
            {REASON_LABELS[request.reason]} · Created {formatRelative(request.createdAt)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold tabular-nums text-foreground font-display">
            {formatMinorUnits(request.requestedAmount.amountMinor, request.requestedAmount.currency)}
          </p>
          <p className="text-[12px] text-muted-foreground">Requested amount</p>
          {request.approvedAmount && (
            <p className="mt-1 text-[12px] text-muted-foreground">
              Approved{" "}
              <span className="tabular-nums font-semibold text-foreground">
                {formatMinorUnits(request.approvedAmount.amountMinor, request.approvedAmount.currency)}
              </span>
              {request.approvedAmount.amountMinor < request.requestedAmount.amountMinor && " (partial)"}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Original charge */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Original Charge</h2>
          {charge ? (
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-[12px] text-muted-foreground">Charge ID</span>
                <span className="font-mono text-[12px] text-foreground">{charge.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[12px] text-muted-foreground">Amount</span>
                <span className="tabular-nums text-[13px] font-semibold text-foreground">
                  {formatMinorUnits(charge.amount.amountMinor, charge.amount.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[12px] text-muted-foreground">Description</span>
                <span className="text-[12px] text-foreground max-w-[180px] text-right">{charge.description}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[12px] text-muted-foreground">Status</span>
                <StatusPill status={charge.status} size="sm" />
              </div>
              <div className="flex justify-between">
                <span className="text-[12px] text-muted-foreground">Provider ref</span>
                <span className="font-mono text-[11px] text-muted-foreground">{charge.providerReference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[12px] text-muted-foreground">Created</span>
                <span className="text-[12px] tabular-nums text-foreground">{formatDateTime(charge.createdAt)}</span>
              </div>
            </div>
          ) : <p className="text-[13px] text-muted-foreground">Charge not found</p>}
        </div>

        {/* Customer */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Customer</h2>
          {customer ? (
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-[12px] text-muted-foreground">Name</span>
                <Link to={`/customers`} className="text-[13px] font-medium text-primary hover:underline">
                  {customer.name}
                </Link>
              </div>
              <div className="flex justify-between">
                <span className="text-[12px] text-muted-foreground">Email</span>
                <span className="text-[12px] text-foreground">{customer.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[12px] text-muted-foreground">Customer since</span>
                <span className="text-[12px] tabular-nums text-foreground">{formatDateTime(customer.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[12px] text-muted-foreground">Other refunds</span>
                <span className="text-[13px] font-medium text-foreground">{customerRefunds.length}</span>
              </div>
            </div>
          ) : <p className="text-[13px] text-muted-foreground">Customer not found</p>}

          {customerRefunds.length > 0 && (
            <div className="pt-2 border-t border-border space-y-1.5">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Prior refunds</p>
              {customerRefunds.slice(0, 3).map((r) => (
                <div key={r.id} className="flex items-center justify-between">
                  <Link to={`/refunds/${r.id}`} className="font-mono text-[11px] text-primary hover:underline">{r.id}</Link>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-[11px] text-foreground">
                      {formatMinorUnits(r.requestedAmount.amountMinor, r.requestedAmount.currency)}
                    </span>
                    <StatusPill status={r.status} size="sm" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Customer note */}
      {request.customerNote && (
        <div className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">Customer Note</h2>
          <p className="text-[13px] text-foreground leading-relaxed">{request.customerNote}</p>
        </div>
      )}

      {/* Refund transaction */}
      {transaction && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/30 p-5 space-y-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">Refund Transaction</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] text-muted-foreground">Transaction ID</p>
              <p className="font-mono text-[12px] text-foreground">{transaction.id}</p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Provider Ref</p>
              <p className="font-mono text-[12px] text-foreground">{transaction.providerReference}</p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Amount</p>
              <p className="tabular-nums text-[15px] font-bold text-foreground">
                {formatMinorUnits(transaction.amount.amountMinor, transaction.amount.currency)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Settled</p>
              <p className="text-[12px] tabular-nums text-foreground">
                {transaction.settledAt ? formatDateTime(transaction.settledAt) : "Pending"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Activity timeline */}
      <div className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground mb-5">Timeline</h2>
        {activity.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">No activity recorded.</p>
        ) : (
          <ol className="relative border-l border-border ml-3 space-y-5">
            {[...activity].reverse().map((entry, i) => (
              <li key={entry.id} className="ml-5">
                <span className={`absolute -left-[7px] flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-card ${
                  entry.toStatus === "succeeded" ? "bg-green-500" :
                  entry.toStatus === "declined" || entry.toStatus === "failed" ? "bg-red-400" :
                  entry.toStatus === "processing" ? "bg-violet-500" :
                  entry.toStatus === "approved" ? "bg-emerald-500" :
                  entry.toStatus === "under_review" ? "bg-blue-500" :
                  "bg-slate-400"
                }`} />
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-semibold text-foreground capitalize">
                      {entry.toStatus.replace(/_/g, " ")}
                    </span>
                    <span className="text-[11px] text-muted-foreground">by {entry.actor.name} ({entry.actor.type})</span>
                  </div>
                  {entry.note && (
                    <p className="text-[12px] text-muted-foreground">{entry.note}</p>
                  )}
                  <p className="text-[11px] text-slate-400 tabular-nums">{formatDateTime(entry.createdAt)}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
