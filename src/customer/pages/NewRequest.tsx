import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Info } from "lucide-react";
import { provider } from "@/lib/providers";
import { useSession } from "@/lib/auth";
import { remainingRefundable } from "@/lib/derive";
import { formatMinorUnits, decimalToMinor, minorToDecimal } from "@/lib/utils/money";
import { REASON_OPTIONS } from "@/lib/reasons";
import EmptyState from "@/components/ui/EmptyState";
import { CardSkeleton } from "@/components/ui/LoadingSkeleton";
import type {
  Charge,
  RefundReasonCode,
  RefundTransaction,
} from "@/lib/providers/types";

/**
 * A customer opening a refund request against one of their own charges.
 *
 * The amount field is capped by `remainingRefundable`, which is derived from
 * the ledger — so the form cannot even offer an over-refund, and the provider
 * refuses one anyway if it somehow got past here.
 */
export default function NewRequest() {
  const { user } = useSession();
  const navigate = useNavigate();
  const [charges, setCharges] = useState<readonly Charge[]>([]);
  const [transactions, setTransactions] = useState<readonly RefundTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  const [chargeId, setChargeId] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState<RefundReasonCode>("customer_request");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const customerId = user?.customerId;
    if (!customerId) return;
    Promise.all([
      provider.listCharges({ customerId }),
      provider.listRefundTransactions(),
    ])
      .then(([ch, tx]) => {
        // Only offer orders with something left to refund. The ceiling is
        // derived from the ledger, so a fully refunded order simply drops out.
        setCharges(
          ch.filter(
            (c) =>
              c.status !== "failed" &&
              c.status !== "pending" &&
              remainingRefundable(c, tx) > 0,
          ),
        );
        setTransactions(tx);
      })
      .finally(() => setLoading(false));
  }, [user?.customerId]);

  const charge = charges.find((c) => c.id === chargeId) ?? null;
  const max = charge ? remainingRefundable(charge, transactions) : 0;

  // Selecting a charge pre-fills the full remaining amount, which is what most
  // people want; they can type a smaller figure for a partial.
  useEffect(() => {
    if (charge) setAmount(String(minorToDecimal(max, charge.amount.currency)));
  }, [chargeId, charge, max]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!charge || !user?.customerId) return;
    setBusy(true);
    setError(null);
    try {
      const minor = decimalToMinor(Number(amount), charge.amount.currency);
      const request = await provider.createRefundRequest({
        chargeId: charge.id,
        customerId: user.customerId,
        requestedAmountMinor: minor,
        currency: charge.amount.currency,
        reason,
        customerNote: note.trim(),
        actorName: user.name,
        actorType: "customer",
      });
      navigate(`/requests/${request.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That request could not be created.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <CardSkeleton />;

  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        Dashboard
      </Link>

      <header>
        <h1 className="font-display text-[24px] font-bold tracking-tight text-foreground">
          Request a refund
        </h1>
        <p className="mt-1 text-[13.5px] text-muted-foreground">
          Pick the order, tell us how much and why. You will see every step afterwards.
        </p>
      </header>

      {charges.length === 0 ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            icon={Info}
            title="No refundable orders"
            description="There are no settled charges on your account to refund yet."
          />
        </div>
      ) : (
        <form onSubmit={submit} className="rounded-xl border border-border bg-card p-5">
          <label htmlFor="req-charge" className="mb-1.5 block text-[13px] font-medium text-foreground">
            Which order?
          </label>
          <select
            id="req-charge"
            value={chargeId}
            onChange={(e) => setChargeId(e.target.value)}
            required
            className="mb-5 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary"
          >
            <option value="">Select an order…</option>
            {charges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.description} — {formatMinorUnits(c.amount.amountMinor, c.amount.currency)} (
                {new Date(c.createdAt).toLocaleDateString()})
              </option>
            ))}
          </select>

          {charge && (
            <>
              <label
                htmlFor="req-amount"
                className="mb-1.5 block text-[13px] font-medium text-foreground"
              >
                How much?
              </label>
              <input
                id="req-amount"
                type="number"
                step="0.01"
                min="0.01"
                max={minorToDecimal(max, charge.amount.currency)}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-mono text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
              />
              <p className="mb-5 mt-1.5 text-[12px] text-muted-foreground">
                Up to {formatMinorUnits(max, charge.amount.currency)} is still refundable on this
                order.
              </p>
            </>
          )}

          <label htmlFor="req-reason" className="mb-1.5 block text-[13px] font-medium text-foreground">
            Why?
          </label>
          <select
            id="req-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value as RefundReasonCode)}
            className="mb-5 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary"
          >
            {REASON_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <label htmlFor="req-note" className="mb-1.5 block text-[13px] font-medium text-foreground">
            Tell us what happened
          </label>
          <textarea
            id="req-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={4}
            className="mb-5 w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
          />

          {error && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || !charge}
            className="rounded-lg bg-primary px-4 py-2.5 text-[13.5px] font-semibold text-primary-foreground disabled:opacity-60"
          >
            {busy ? "Submitting…" : "Submit request"}
          </button>
        </form>
      )}
    </div>
  );
}
