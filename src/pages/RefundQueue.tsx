import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Search, ChevronUp, ChevronDown,
  CheckCircle, XCircle, Eye, AlertTriangle,
  ExternalLink, Clock, User, CreditCard, RefreshCw, Plus,
} from "lucide-react";
import { provider } from "@/lib/providers";
import { refundedForCharge, remainingRefundable } from "@/lib/derive";
import { DECLINE_REASON_OPTIONS, REASON_LABELS } from "@/lib/reasons";
import { formatMinorUnits } from "@/lib/utils/money";
import { formatDate, formatDateTime, formatRelative } from "@/lib/utils/dates";
import { TableRowSkeleton, Skeleton } from "@/components/ui/LoadingSkeleton";
import StatusPill from "@/components/ui/StatusPill";
import Drawer from "@/components/ui/Drawer";
import type {
  RefundRequest, Charge, Customer,
  RefundRequestStatus, RefundReasonCode, DeclineReasonCode,
} from "@/lib/providers/types";

// ── Constants ──────────────────────────────────────────────────────────────────

const APPROVE_REASONS: { value: RefundReasonCode; label: string }[] = [
  { value: "duplicate", label: "Duplicate charge" },
  { value: "fraudulent", label: "Fraudulent transaction" },
  { value: "customer_request", label: "Customer request" },
  { value: "product_not_received", label: "Product not received" },
  { value: "product_unacceptable", label: "Product unacceptable" },
  { value: "subscription_canceled", label: "Subscription canceled" },
  { value: "order_change", label: "Order change" },
  { value: "other", label: "Other" },
];

type SortField = "createdAt" | "requestedAmount" | "status";
type SortDir = "asc" | "desc";

interface Row extends RefundRequest {
  charge: Charge | null;
  customer: Customer | null;
  /** Derived from the transactions already on this charge — never stored. */
  remainingRefundableMinor: number;
  alreadyRefundedMinor: number;
}

// ── Drawer content ─────────────────────────────────────────────────────────────

interface DrawerState {
  row: Row;
  priorRefunds: RefundRequest[];
  loadingExtra: boolean;
}

// Sub-component: approve/decline inline action panel
interface ActionPanelProps {
  row: Row;
  onApprove: (amountMinor: number, reason: RefundReasonCode, note: string) => Promise<void>;
  onDecline: (reason: DeclineReasonCode, note: string) => Promise<void>;
}

function ActionPanel({ row, onApprove, onDecline }: ActionPanelProps) {
  const [mode, setMode] = useState<"idle" | "approve" | "decline">("idle");
  const [approveAmount, setApproveAmount] = useState(
    (row.requestedAmount.amountMinor / 100).toFixed(2)
  );
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The ceiling is what the ledger says is left on the charge, not the charge total.
  const maxMinor = row.remainingRefundableMinor;
  const maxAmount = maxMinor / 100;

  const submit = async () => {
    if (!reason) { setError("A reason code is required."); return; }
    setError(null);
    setLoading(true);
    try {
      if (mode === "approve") {
        const minor = Math.round(parseFloat(approveAmount) * 100);
        if (isNaN(minor) || minor <= 0) { setError("Enter a valid amount."); setLoading(false); return; }
        if (minor > maxMinor) {
          setError(`Only ${formatMinorUnits(maxMinor, row.requestedAmount.currency)} remains refundable on this charge.`);
          setLoading(false);
          return;
        }
        await onApprove(minor, reason as RefundReasonCode, note);
      } else {
        await onDecline(reason as DeclineReasonCode, note);
      }
      setMode("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setLoading(false);
    }
  };

  const canAct = row.status === "requested" || row.status === "under_review";
  if (!canAct) return null;

  if (mode === "idle") {
    return (
      <div className="flex gap-2">
        <button
          onClick={() => { setMode("approve"); setReason(""); setNote(""); setError(null); }}
          className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-[13px] font-semibold text-white transition-colors"
        >
          <CheckCircle size={14} /> Approve
        </button>
        <button
          onClick={() => { setMode("decline"); setReason(""); setNote(""); setError(null); }}
          className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:hover:bg-red-950/70 px-4 py-2.5 text-[13px] font-semibold text-red-700 dark:text-red-400 transition-colors"
        >
          <XCircle size={14} /> Decline
        </button>
      </div>
    );
  }

  const isApprove = mode === "approve";

  return (
    <div className={`rounded-xl border p-4 space-y-3 ${
      isApprove
        ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
        : "border-red-200 bg-red-50/60 dark:border-red-800 dark:bg-red-950/30"
    }`}>
      <div className="flex items-center justify-between">
        <p className={`text-[12px] font-semibold uppercase tracking-wide ${isApprove ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}>
          {isApprove ? "Approve Refund" : "Decline Refund"}
        </p>
        <button onClick={() => setMode("idle")} className="text-[11px] text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
      </div>

      {isApprove && (
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Refund amount (USD)</label>
          <div className="flex items-center gap-2">
            <span className="text-[13px] text-muted-foreground">$</span>
            <input
              type="number"
              min="0.01"
              step="0.01"
              max={maxAmount}
              value={approveAmount}
              onChange={(e) => setApproveAmount(e.target.value)}
              className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-[13px] tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>Requested: {formatMinorUnits(row.requestedAmount.amountMinor, row.requestedAmount.currency)}</span>
            <span>
              Refundable: {formatMinorUnits(maxMinor, row.requestedAmount.currency)}
              {row.alreadyRefundedMinor > 0 && (
                <> · {formatMinorUnits(row.alreadyRefundedMinor, row.requestedAmount.currency)} already returned</>
              )}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Enter less than the requested amount to issue a partial refund.
          </p>
        </div>
      )}

      <div className="space-y-1">
        <label className="text-[11px] font-medium text-muted-foreground">
          {isApprove ? "Reason code" : "Decline reason"} <span className="text-red-500">*</span>
        </label>
        <select
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="">Select…</option>
          {isApprove
            ? APPROVE_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)
            : DECLINE_REASON_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>

      <div className="space-y-1">
        <label className="text-[11px] font-medium text-muted-foreground">Internal note (optional)</label>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder="Logged to activity trail…"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px] resize-none focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {error && (
        <p className="flex items-center gap-1.5 text-[12px] text-red-600 dark:text-red-400">
          <AlertTriangle size={12} /> {error}
        </p>
      )}

      <button
        onClick={submit}
        disabled={loading}
        className={`w-full rounded-lg px-4 py-2.5 text-[13px] font-semibold text-white transition-colors disabled:opacity-50 ${
          isApprove ? "bg-emerald-600 hover:bg-emerald-700" : "bg-red-600 hover:bg-red-700"
        }`}
      >
        {loading ? "Processing…" : isApprove ? "Confirm Approval" : "Confirm Decline"}
      </button>
    </div>
  );
}

// ── Detail drawer content ──────────────────────────────────────────────────────

interface RefundDrawerContentProps {
  drawerState: DrawerState;
  onApprove: (amountMinor: number, reason: RefundReasonCode, note: string) => Promise<void>;
  onDecline: (reason: DeclineReasonCode, note: string) => Promise<void>;
}

function RefundDrawerContent({ drawerState, onApprove, onDecline }: RefundDrawerContentProps) {
  const { row, priorRefunds, loadingExtra } = drawerState;

  return (
    <div className="space-y-0 divide-y divide-border">
      {/* Summary */}
      <div className="px-6 py-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Requested</p>
            <p className="text-2xl font-bold tabular-nums text-foreground font-display">
              {formatMinorUnits(row.requestedAmount.amountMinor, row.requestedAmount.currency)}
            </p>
          </div>
          <StatusPill status={row.status} />
        </div>
        <div className="grid grid-cols-2 gap-y-2 text-[12px]">
          <span className="text-muted-foreground">Reason</span>
          <span className="text-foreground text-right">{REASON_LABELS[row.reason] ?? row.reason}</span>
          <span className="text-muted-foreground">Created</span>
          <span className="tabular-nums text-foreground text-right">{formatDate(row.createdAt)}</span>
          <span className="text-muted-foreground">Last updated</span>
          <span className="text-foreground text-right">{formatRelative(row.updatedAt)}</span>
          {row.linkedTicketId && (
            <>
              <span className="text-muted-foreground">Linked ticket</span>
              <span className="text-right">
                <Link to="/tickets" className="font-mono text-[11px] text-primary hover:underline">{row.linkedTicketId}</Link>
              </span>
            </>
          )}
        </div>
        {row.customerNote && (
          <div className="rounded-lg bg-secondary/60 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Customer note</p>
            <p className="text-[12px] text-foreground leading-relaxed">{row.customerNote}</p>
          </div>
        )}
        <Link
          to={`/refunds/${row.id}`}
          className="flex items-center gap-1 text-[12px] text-primary hover:underline"
        >
          View full timeline <ExternalLink size={11} />
        </Link>
      </div>

      {/* Original charge */}
      <div className="px-6 py-5 space-y-3">
        <div className="flex items-center gap-2">
          <CreditCard size={13} className="text-muted-foreground" />
          <h3 className="text-[12px] font-semibold text-muted-foreground uppercase tracking-wide">Original Charge</h3>
        </div>
        {row.charge ? (
          <div className="rounded-xl border border-border bg-secondary/40 px-4 py-3 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[13px] font-medium text-foreground leading-snug">{row.charge.description}</p>
              <p className="tabular-nums text-[15px] font-bold text-foreground shrink-0">
                {formatMinorUnits(row.charge.amount.amountMinor, row.charge.amount.currency)}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-y-1.5 text-[11px]">
              <span className="text-muted-foreground">Charge ID</span>
              <span className="font-mono text-foreground text-right">{row.charge.id}</span>
              <span className="text-muted-foreground">Provider ref</span>
              <span className="font-mono text-muted-foreground text-right">{row.charge.providerReference}</span>
              <span className="text-muted-foreground">Status</span>
              <span className="text-right"><StatusPill status={row.charge.status} size="sm" /></span>
              <span className="text-muted-foreground">Charged</span>
              <span className="tabular-nums text-foreground text-right">{formatDateTime(row.charge.createdAt)}</span>
              {row.charge.settledAt && (
                <>
                  <span className="text-muted-foreground">Settled</span>
                  <span className="tabular-nums text-foreground text-right">{formatDateTime(row.charge.settledAt)}</span>
                </>
              )}
            </div>
          </div>
        ) : (
          <p className="text-[13px] text-muted-foreground">Charge data unavailable</p>
        )}
      </div>

      {/* Customer history */}
      <div className="px-6 py-5 space-y-3">
        <div className="flex items-center gap-2">
          <User size={13} className="text-muted-foreground" />
          <h3 className="text-[12px] font-semibold text-muted-foreground uppercase tracking-wide">Customer</h3>
        </div>
        {row.customer ? (
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-[12px] font-bold text-primary shrink-0">
                {row.customer.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-foreground">{row.customer.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">{row.customer.email}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-y-1.5 text-[11px]">
              <span className="text-muted-foreground">Customer since</span>
              <span className="tabular-nums text-foreground text-right">{formatDate(row.customer.createdAt)}</span>
              <span className="text-muted-foreground">Previous refunds</span>
              {loadingExtra
                ? <span className="text-right"><Skeleton className="h-3 w-8 ml-auto" /></span>
                : <span className="text-right font-semibold text-foreground">{priorRefunds.length}</span>
              }
            </div>
          </div>
        ) : (
          <p className="text-[13px] text-muted-foreground">Customer not found</p>
        )}

        {/* Prior refunds list */}
        {!loadingExtra && priorRefunds.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Prior refund requests</p>
            {priorRefunds.slice(0, 5).map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 bg-secondary/50 hover:bg-secondary transition-colors"
              >
                <Link to={`/refunds/${r.id}`} className="font-mono text-[11px] text-primary hover:underline shrink-0">
                  {r.id}
                </Link>
                <span className="text-[11px] text-muted-foreground flex-1 truncate text-center">
                  {REASON_LABELS[r.reason]}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="tabular-nums text-[11px] text-foreground">
                    {formatMinorUnits(r.requestedAmount.amountMinor, r.requestedAmount.currency)}
                  </span>
                  <StatusPill status={r.status} size="sm" />
                </div>
              </div>
            ))}
            {priorRefunds.length > 5 && (
              <p className="text-[11px] text-muted-foreground text-center">+{priorRefunds.length - 5} more</p>
            )}
          </div>
        )}
      </div>

      {/* Approve / decline actions */}
      <div className="px-6 py-5">
        <ActionPanel row={row} onApprove={onApprove} onDecline={onDecline} />
      </div>
    </div>
  );
}

// ── Mobile card row ────────────────────────────────────────────────────────────

function MobileCard({ row, onOpen }: { row: Row; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="w-full text-left rounded-xl border border-border bg-card p-4 space-y-3 hover:border-primary/40 hover:shadow-sm transition-all"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[12px] text-primary">{row.id}</p>
          <p className="text-[13px] font-medium text-foreground mt-0.5">{row.customer?.name ?? "—"}</p>
          <p className="text-[11px] text-muted-foreground">{row.customer?.email ?? ""}</p>
        </div>
        <div className="shrink-0 text-right space-y-1">
          <p className="tabular-nums text-[15px] font-bold text-foreground">
            {formatMinorUnits(row.requestedAmount.amountMinor, row.requestedAmount.currency)}
          </p>
          <StatusPill status={row.status} size="sm" />
        </div>
      </div>
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{REASON_LABELS[row.reason] ?? row.reason}</span>
        <span className="flex items-center gap-1 tabular-nums">
          <Clock size={10} /> {formatDate(row.createdAt)}
        </span>
      </div>
    </button>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function RefundQueue() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<RefundRequestStatus | "">("");
  const [reasonFilter, setReasonFilter] = useState<RefundReasonCode | "">("");
  const [sortField, setSortField] = useState<SortField>("createdAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [drawerState, setDrawerState] = useState<DrawerState | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const loadRows = useCallback(async () => {
    const [requests, charges, customers, transactions] = await Promise.all([
      provider.listRefundRequests(),
      provider.listCharges(),
      provider.listCustomers(),
      provider.listRefundTransactions(),
    ]);
    const chargeMap = new Map(charges.map((c) => [c.id, c]));
    const customerMap = new Map(customers.map((c) => [c.id, c]));
    setRows(
      requests.map((r) => {
        const charge = chargeMap.get(r.chargeId) ?? null;
        return {
          ...r,
          charge,
          customer: customerMap.get(r.customerId) ?? null,
          alreadyRefundedMinor: refundedForCharge(r.chargeId, transactions),
          remainingRefundableMinor: charge ? remainingRefundable(charge, transactions) : 0,
        };
      })
    );
    setLoading(false);
  }, []);

  useEffect(() => { loadRows(); }, [loadRows]);

  const openDrawer = useCallback(async (row: Row) => {
    setDrawerState({ row, priorRefunds: [], loadingExtra: true });
    const all = await provider.listRefundRequests({ customerId: row.customerId });
    const prior = all.filter((r) => r.id !== row.id);
    setDrawerState({ row, priorRefunds: [...prior], loadingExtra: false });
  }, []);

  const refreshDrawerRow = useCallback((updated: RefundRequest) => {
    setRows((prev) =>
      prev.map((r) => r.id === updated.id ? { ...r, ...updated } : r)
    );
    setDrawerState((ds) => ds ? { ...ds, row: { ...ds.row, ...updated } } : null);
  }, []);

  const handleApprove = useCallback(async (
    amountMinor: number,
    reason: RefundReasonCode,
    note: string,
  ) => {
    if (!drawerState) return;
    const snapshot = rows;
    // Optimistic update
    setRows((prev) =>
      prev.map((r) => r.id === drawerState.row.id ? { ...r, status: "processing" as const } : r)
    );
    setDrawerState((ds) => ds ? { ...ds, row: { ...ds.row, status: "processing" as const } } : null);
    try {
      const { request } = await provider.approveRefund({
        refundRequestId: drawerState.row.id,
        amountMinor,
        reason,
        note: note || undefined,
        actorName: "Store Team",
      });
      refreshDrawerRow(request);
      await loadRows();
    } catch (e) {
      setRows(snapshot);
      setDrawerState((ds) => ds ? { ...ds, row: snapshot.find((r) => r.id === ds.row.id) ?? ds.row } : null);
      throw e;
    }
  }, [drawerState, rows, loadRows, refreshDrawerRow]);

  const handleDecline = useCallback(async (
    reason: DeclineReasonCode,
    note: string,
  ) => {
    if (!drawerState) return;
    const snapshot = rows;
    setRows((prev) =>
      prev.map((r) => r.id === drawerState.row.id ? { ...r, status: "declined" as const } : r)
    );
    setDrawerState((ds) => ds ? { ...ds, row: { ...ds.row, status: "declined" as const } } : null);
    try {
      const updated = await provider.declineRefund({
        refundRequestId: drawerState.row.id,
        reason,
        note: note || undefined,
        actorName: "Store Team",
      });
      refreshDrawerRow(updated);
      await loadRows();
    } catch (e) {
      setRows(snapshot);
      setDrawerState((ds) => ds ? { ...ds, row: snapshot.find((r) => r.id === ds.row.id) ?? ds.row } : null);
      throw e;
    }
  }, [drawerState, rows, loadRows, refreshDrawerRow]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortField(field); setSortDir("desc"); }
  };

  const filtered = rows
    .filter((r) => {
      const q = search.toLowerCase();
      if (q && !r.id.toLowerCase().includes(q) && !(r.customer?.name.toLowerCase().includes(q)) && !(r.customer?.email.toLowerCase().includes(q))) return false;
      if (statusFilter && r.status !== statusFilter) return false;
      if (reasonFilter && r.reason !== reasonFilter) return false;
      return true;
    })
    .sort((a, b) => {
      const mul = sortDir === "asc" ? 1 : -1;
      if (sortField === "createdAt") return mul * a.createdAt.localeCompare(b.createdAt);
      if (sortField === "requestedAmount") return mul * (a.requestedAmount.amountMinor - b.requestedAmount.amountMinor);
      if (sortField === "status") return mul * a.status.localeCompare(b.status);
      return 0;
    });

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ChevronDown size={12} className="text-slate-300" />;
    return sortDir === "asc"
      ? <ChevronUp size={12} className="text-primary" />
      : <ChevronDown size={12} className="text-primary" />;
  };

  const canAct = (r: RefundRequest) => r.status === "requested" || r.status === "under_review";

  // Summary counts
  const pendingCount = rows.filter((r) => canAct(r)).length;
  const processingCount = rows.filter((r) => r.status === "processing" || r.status === "approved").length;

  return (
    <div className="p-6 lg:p-8 space-y-5 max-w-[1400px]">
      {/* Summary strip */}
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/refunds/new"
          className="order-last ml-auto inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-[13px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus size={14} aria-hidden="true" />
          New refund
        </Link>
        {[
          { label: "Needs action", value: pendingCount, color: "text-amber-600 dark:text-amber-400" },
          { label: "Processing", value: processingCount, color: "text-violet-600 dark:text-violet-400" },
          { label: "Total requests", value: rows.length, color: "text-foreground" },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2">
            <span className={`tabular-nums text-[17px] font-bold font-display ${s.color}`}>{s.value}</span>
            <span className="text-[12px] text-muted-foreground">{s.label}</span>
          </div>
        ))}
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID or customer…"
            className="w-full rounded-lg border border-border bg-card pl-9 pr-3 py-2 text-[13px] placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as RefundRequestStatus | "")}
          className="rounded-lg border border-border bg-card px-3 py-2 text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {(["requested","under_review","approved","processing","succeeded","declined","failed"] as RefundRequestStatus[]).map((s) => (
            <option key={s} value={s}>{s.replace(/_/g," ")}</option>
          ))}
        </select>

        <select
          value={reasonFilter}
          onChange={(e) => setReasonFilter(e.target.value as RefundReasonCode | "")}
          className="rounded-lg border border-border bg-card px-3 py-2 text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          aria-label="Filter by reason"
        >
          <option value="">All reasons</option>
          {Object.entries(REASON_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>

        <span className="text-[12px] text-muted-foreground ml-auto">
          {filtered.length} of {rows.length}
        </span>
      </div>

      {globalError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
          <AlertTriangle size={14} /> {globalError}
        </div>
      )}

      {/* Desktop table */}
      <div className="hidden md:block rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]" role="table">
            <thead>
              <tr className="border-b border-border bg-secondary/50">
                <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Request</th>
                <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Customer</th>
                <th
                  className="px-4 py-3 text-left font-semibold text-muted-foreground cursor-pointer select-none hover:text-foreground transition-colors"
                  onClick={() => toggleSort("requestedAmount")}
                  aria-sort={sortField === "requestedAmount" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                >
                  <span className="flex items-center gap-1">Amount <SortIcon field="requestedAmount" /></span>
                </th>
                <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Reason</th>
                <th
                  className="px-4 py-3 text-left font-semibold text-muted-foreground cursor-pointer select-none hover:text-foreground transition-colors"
                  onClick={() => toggleSort("status")}
                  aria-sort={sortField === "status" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                >
                  <span className="flex items-center gap-1">Status <SortIcon field="status" /></span>
                </th>
                <th
                  className="px-4 py-3 text-left font-semibold text-muted-foreground cursor-pointer select-none hover:text-foreground transition-colors"
                  onClick={() => toggleSort("createdAt")}
                  aria-sort={sortField === "createdAt" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                >
                  <span className="flex items-center gap-1">Created <SortIcon field="createdAt" /></span>
                </th>
                <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 8 }).map((_, i) => <TableRowSkeleton key={i} cols={7} />)
                : filtered.length === 0
                ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-14 text-center text-[13px] text-muted-foreground">
                      No refund requests match your filters.
                    </td>
                  </tr>
                )
                : filtered.map((row) => {
                  const isDrawerOpen = drawerState?.row.id === row.id;
                  return (
                    <tr
                      key={row.id}
                      className={`border-b border-border/60 last:border-0 transition-colors cursor-pointer ${
                        isDrawerOpen ? "bg-primary/5" : "hover:bg-secondary/30"
                      }`}
                      onClick={() => openDrawer(row)}
                      tabIndex={0}
                      role="button"
                      aria-label={`Open details for refund ${row.id}`}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openDrawer(row); }}}
                    >
                      <td className="px-4 py-3">
                        <span className="font-mono text-[12px] text-primary">{row.id}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-medium text-foreground">{row.customer?.name ?? "—"}</p>
                          <p className="text-[11px] text-muted-foreground">{row.customer?.email ?? ""}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums font-semibold text-foreground">
                        {formatMinorUnits(row.requestedAmount.amountMinor, row.requestedAmount.currency)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {REASON_LABELS[row.reason] ?? row.reason}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={row.status} />
                      </td>
                      <td className="px-4 py-3 text-muted-foreground tabular-nums text-[12px]">
                        <span title={row.createdAt}>{formatDate(row.createdAt)}</span>
                      </td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={(e) => { e.stopPropagation(); openDrawer(row); }}
                            className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                            aria-label={`View details for ${row.id}`}
                          >
                            <Eye size={14} />
                          </button>
                          <Link
                            to={`/refunds/${row.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                            aria-label={`Open full detail page for ${row.id}`}
                          >
                            <ExternalLink size={14} />
                          </Link>
                          {canAct(row) && (
                            <>
                              <button
                                onClick={(e) => { e.stopPropagation(); openDrawer(row); }}
                                className="rounded-md p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950 transition-colors"
                                aria-label={`Approve ${row.id}`}
                              >
                                <CheckCircle size={14} />
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); openDrawer(row); }}
                                className="rounded-md p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
                                aria-label={`Decline ${row.id}`}
                              >
                                <XCircle size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile stacked cards */}
      <div className="md:hidden space-y-3">
        {loading
          ? Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-3">
                <div className="flex justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-16" />
                </div>
                <Skeleton className="h-4 w-3/4" />
                <div className="flex justify-between">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
              </div>
            ))
          : filtered.length === 0
          ? (
            <p className="text-center text-[13px] text-muted-foreground py-12">No refund requests match your filters.</p>
          )
          : filtered.map((row) => (
              <MobileCard key={row.id} row={row} onOpen={() => openDrawer(row)} />
            ))}
      </div>

      {/* Detail drawer */}
      <Drawer
        open={drawerState !== null}
        onClose={() => setDrawerState(null)}
        title="Refund Request"
        subtitle={drawerState?.row.id}
        width="lg"
      >
        {drawerState && (
          <RefundDrawerContent
            key={drawerState.row.id}
            drawerState={drawerState}
            onApprove={handleApprove}
            onDecline={handleDecline}
          />
        )}
      </Drawer>
    </div>
  );
}
