import { useState } from "react";
import { Lock, Save } from "lucide-react";
import { provider } from "@/lib/providers";
import { remainingRefundable } from "@/lib/derive";
import { decimalToMinor, formatMinorUnits, minorToDecimal } from "@/lib/utils/money";
import { REASON_OPTIONS } from "@/lib/reasons";
import { ProcedureEditor } from "@/pages/NewRefund";
import {
  LEGAL_TRANSITIONS,
  type Charge,
  type ProcedureStep,
  type RefundRequest,
  type RefundReasonCode,
  type RefundRequestStatus,
  type RefundTransaction,
} from "@/lib/providers/types";

/**
 * Editing an open refund.
 *
 * Everything on this panel is an *input to a decision* — the ask, the reason,
 * the note, the steps. None of it is a settled figure. Once a refund
 * transaction exists the amount field locks, because the totals across the app
 * are sums over those transactions: rewriting the ask behind a settled refund
 * would let a screen disagree with the ledger. The provider refuses it too, so
 * the lock here is the explanation rather than the enforcement.
 *
 * Status is a dropdown of *legal* next states, read from the same transition
 * table the provider validates against — there is no free-form status setter.
 */
export interface EditRefundPanelProps {
  readonly request: RefundRequest;
  readonly charge: Charge | null;
  readonly transactions: readonly RefundTransaction[];
  readonly onSaved: (updated: RefundRequest) => void | Promise<void>;
  readonly onClose: () => void;
}

export default function EditRefundPanel({
  request,
  charge,
  transactions,
  onSaved,
  onClose,
}: EditRefundPanelProps) {
  const settled = transactions.some((t) => t.refundRequestId === request.id);
  const currency = request.requestedAmount.currency;

  const [amount, setAmount] = useState(
    String(minorToDecimal(request.requestedAmount.amountMinor, currency)),
  );
  const [reason, setReason] = useState<RefundReasonCode>(request.reason);
  const [note, setNote] = useState(request.customerNote);
  const [procedure, setProcedure] = useState<Omit<ProcedureStep, "id">[]>(
    request.procedure.map(({ id: _id, ...rest }) => {
      void _id;
      return rest;
    }),
  );
  const [nextStatus, setNextStatus] = useState<RefundRequestStatus | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ceiling = charge ? remainingRefundable(charge, transactions) : null;
  // Only transitions this screen can drive without extra input. Approving and
  // declining have their own dialogs — they write money and need reason codes.
  const statusOptions = LEGAL_TRANSITIONS[request.status].filter(
    (s) => s !== "approved" && s !== "declined",
  );

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // Keep the ids we already have so completed timestamps are not reset.
      const withIds = procedure.map((step, i) => ({
        ...step,
        id: request.procedure[i]?.id ?? `step_new_${i}`,
      }));

      let updated = await provider.updateRefundRequest({
        id: request.id,
        requestedAmountMinor: settled ? undefined : decimalToMinor(Number(amount), currency),
        reason,
        customerNote: note,
        procedure: withIds,
        actorName: "Store Team",
      });

      if (nextStatus) {
        updated = await provider.setRefundStatus({
          id: request.id,
          to: nextStatus,
          actorName: "Store Team",
        });
      }

      await onSaved(updated);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Those changes could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="edit-amount" className="mb-1.5 block text-[13px] font-medium text-foreground">
            Requested amount ({currency})
          </label>
          <input
            id="edit-amount"
            type="number"
            step="0.01"
            min="0.01"
            max={ceiling !== null ? String(minorToDecimal(ceiling, currency)) : undefined}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={settled}
            className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-mono text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60"
          />
          {settled ? (
            <p className="mt-1.5 flex items-start gap-1.5 text-[12px] text-muted-foreground">
              <Lock size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
              A refund transaction exists for this request, so the amount is frozen. Every total in
              the app is summed from that transaction — correcting it means a new request, not an
              edit.
            </p>
          ) : (
            ceiling !== null && (
              <p className="mt-1.5 text-[12px] text-muted-foreground">
                {formatMinorUnits(ceiling, currency)} still refundable on this charge.
              </p>
            )
          )}
        </div>

        <div>
          <label htmlFor="edit-reason" className="mb-1.5 block text-[13px] font-medium text-foreground">
            Reason code
          </label>
          <select
            id="edit-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value as RefundReasonCode)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary"
          >
            {REASON_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="edit-note" className="mb-1.5 block text-[13px] font-medium text-foreground">
          Note
        </label>
        <textarea
          id="edit-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
        />
      </div>

      <div>
        <label htmlFor="edit-status" className="mb-1.5 block text-[13px] font-medium text-foreground">
          Move status to
        </label>
        <select
          id="edit-status"
          value={nextStatus}
          onChange={(e) => setNextStatus(e.target.value as RefundRequestStatus | "")}
          className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary sm:max-w-[280px]"
        >
          <option value="">Leave as {request.status.replace(/_/g, " ")}</option>
          {statusOptions.map((status) => (
            <option key={status} value={status}>
              {status.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-[12px] text-muted-foreground">
          {statusOptions.length === 0
            ? "No further transitions are legal from this state."
            : "Only transitions the state machine allows are listed. Approving and declining are separate actions — they write money and need a reason code."}
        </p>
      </div>

      <div>
        <p className="text-[13px] font-medium text-foreground">Checkout procedure</p>
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          What the customer sees on their dashboard, and whose turn each step is.
        </p>
        <ProcedureEditor steps={procedure} onChange={setProcedure} />
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-[13.5px] font-semibold text-primary-foreground disabled:opacity-60"
        >
          <Save size={15} aria-hidden="true" />
          {busy ? "Saving…" : "Save changes"}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-border px-4 py-2.5 text-[13.5px] font-medium text-foreground hover:bg-muted"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
