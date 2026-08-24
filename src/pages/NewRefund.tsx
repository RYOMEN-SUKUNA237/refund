import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { provider } from "@/lib/providers";
import { remainingRefundable } from "@/lib/derive";
import { decimalToMinor, formatMinorUnits, minorToDecimal } from "@/lib/utils/money";
import { REASON_OPTIONS } from "@/lib/reasons";
import { CardSkeleton } from "@/components/ui/LoadingSkeleton";
import {
  DEFAULT_PROCEDURE,
  type Charge,
  type CurrencyCode,
  type Customer,
  type ProcedureStep,
  type RefundReasonCode,
  type RefundTransaction,
} from "@/lib/providers/types";

type Draft = Omit<ProcedureStep, "id">;

/**
 * Keying in a refund by hand.
 *
 * Three things can be created here in one pass — the customer, the charge, and
 * the request — because a merchant taking a refund over the phone often has
 * none of them on file yet. Each is a real record written through the provider,
 * not a shortcut: the request still starts at `requested` and still has to walk
 * the state machine before any money moves.
 */
export default function NewRefund() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState<readonly Customer[]>([]);
  const [charges, setCharges] = useState<readonly Charge[]>([]);
  const [transactions, setTransactions] = useState<readonly RefundTransaction[]>([]);
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const [loading, setLoading] = useState(true);

  // Customer
  const [customerMode, setCustomerMode] = useState<"existing" | "new">("existing");
  const [customerId, setCustomerId] = useState("");
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerEmail, setNewCustomerEmail] = useState("");

  // Charge
  const [chargeMode, setChargeMode] = useState<"existing" | "new">("existing");
  const [chargeId, setChargeId] = useState("");
  const [chargeDescription, setChargeDescription] = useState("");
  const [chargeAmount, setChargeAmount] = useState("");
  const [chargeReference, setChargeReference] = useState("");

  // Request
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState<RefundReasonCode>("customer_request");
  const [note, setNote] = useState("");
  const [procedure, setProcedure] = useState<Draft[]>([...DEFAULT_PROCEDURE]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      provider.listCustomers(),
      provider.listCharges(),
      provider.listRefundTransactions(),
      provider.getMerchant(),
    ])
      .then(([cust, ch, tx, merchant]) => {
        setCustomers(cust);
        setCharges(ch);
        setTransactions(tx);
        setCurrency(merchant.currency);
        if (cust.length === 0) setCustomerMode("new");
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedCharge = charges.find((c) => c.id === chargeId) ?? null;
  const max = selectedCharge ? remainingRefundable(selectedCharge, transactions) : null;
  const chargesForCustomer =
    customerMode === "existing" && customerId
      ? charges.filter((c) => c.customerId === customerId)
      : charges;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // 1 — the customer
      const customer =
        customerMode === "new"
          ? await provider.createCustomer({ name: newCustomerName, email: newCustomerEmail })
          : customers.find((c) => c.id === customerId);
      if (!customer) throw new Error("Pick a customer, or create one.");

      // 2 — the charge
      const charge =
        chargeMode === "new"
          ? await provider.createCharge({
              customerId: customer.id,
              description: chargeDescription.trim(),
              amountMinor: decimalToMinor(Number(chargeAmount), currency),
              currency,
              providerReference: chargeReference.trim() || undefined,
            })
          : charges.find((c) => c.id === chargeId);
      if (!charge) throw new Error("Pick a charge, or record one.");

      // 3 — the request itself
      const request = await provider.createRefundRequest({
        chargeId: charge.id,
        customerId: customer.id,
        requestedAmountMinor: decimalToMinor(Number(amount), charge.amount.currency),
        currency: charge.amount.currency,
        reason,
        customerNote: note.trim(),
        procedure,
        actorName: "Store Team",
        actorType: "merchant",
      });

      navigate(`/refunds/${request.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That refund could not be created.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <CardSkeleton />;

  return (
    <div className="mx-auto max-w-[760px] space-y-5">
      <Link
        to="/refunds"
        className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        Refund queue
      </Link>

      <form onSubmit={submit} className="space-y-5">
        {/* ── Customer ─────────────────────────────────────────────────── */}
        <fieldset className="rounded-xl border border-border bg-card p-5">
          <legend className="px-1 text-[13px] font-semibold text-foreground">Customer</legend>

          <ModeToggle
            value={customerMode}
            onChange={setCustomerMode}
            existingLabel="Existing customer"
            newLabel="New customer"
            existingDisabled={customers.length === 0}
          />

          {customerMode === "existing" ? (
            <>
              <label htmlFor="nr-customer" className="mb-1.5 mt-4 block text-[13px] font-medium text-foreground">
                Who is this for?
              </label>
              <select
                id="nr-customer"
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setChargeId("");
                }}
                required
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary"
              >
                <option value="">Select a customer…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.email}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field
                id="nr-cust-name"
                label="Name"
                value={newCustomerName}
                onChange={setNewCustomerName}
                required
              />
              <Field
                id="nr-cust-email"
                label="Email"
                type="email"
                value={newCustomerEmail}
                onChange={setNewCustomerEmail}
                required
                hint="If they later sign up with this email, this record becomes their account."
              />
            </div>
          )}
        </fieldset>

        {/* ── Charge ───────────────────────────────────────────────────── */}
        <fieldset className="rounded-xl border border-border bg-card p-5">
          <legend className="px-1 text-[13px] font-semibold text-foreground">Original charge</legend>

          <ModeToggle
            value={chargeMode}
            onChange={setChargeMode}
            existingLabel="Existing charge"
            newLabel="Record a charge"
            existingDisabled={chargesForCustomer.length === 0}
          />

          {chargeMode === "existing" ? (
            <>
              <label htmlFor="nr-charge" className="mb-1.5 mt-4 block text-[13px] font-medium text-foreground">
                Which charge is being refunded?
              </label>
              <select
                id="nr-charge"
                value={chargeId}
                onChange={(e) => {
                  setChargeId(e.target.value);
                  const charge = charges.find((c) => c.id === e.target.value);
                  if (charge) {
                    const left = remainingRefundable(charge, transactions);
                    setAmount(String(minorToDecimal(left, charge.amount.currency)));
                  }
                }}
                required
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary"
              >
                <option value="">Select a charge…</option>
                {chargesForCustomer.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} · {c.description} —{" "}
                    {formatMinorUnits(c.amount.amountMinor, c.amount.currency)}
                  </option>
                ))}
              </select>
              {selectedCharge && max !== null && (
                <p className="mt-1.5 text-[12px] text-muted-foreground">
                  {formatMinorUnits(max, selectedCharge.amount.currency)} still refundable — derived
                  from the ledger, not stored on the charge.
                </p>
              )}
            </>
          ) : (
            <div className="mt-4 space-y-4">
              <Field
                id="nr-charge-desc"
                label="What was bought"
                value={chargeDescription}
                onChange={setChargeDescription}
                required
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="nr-charge-amount"
                  label={`Amount paid (${currency})`}
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={chargeAmount}
                  onChange={(v) => {
                    setChargeAmount(v);
                    setAmount(v);
                  }}
                  required
                  mono
                />
                <Field
                  id="nr-charge-ref"
                  label="Provider reference"
                  value={chargeReference}
                  onChange={setChargeReference}
                  hint="Optional — the processor's own id for this payment."
                />
              </div>
            </div>
          )}
        </fieldset>

        {/* ── The request ──────────────────────────────────────────────── */}
        <fieldset className="rounded-xl border border-border bg-card p-5">
          <legend className="px-1 text-[13px] font-semibold text-foreground">Refund request</legend>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field
              id="nr-amount"
              label={`Amount requested (${selectedCharge?.amount.currency ?? currency})`}
              type="number"
              step="0.01"
              min="0.01"
              max={
                max !== null && selectedCharge
                  ? String(minorToDecimal(max, selectedCharge.amount.currency))
                  : undefined
              }
              value={amount}
              onChange={setAmount}
              required
              mono
            />
            <div>
              <label htmlFor="nr-reason" className="mb-1.5 block text-[13px] font-medium text-foreground">
                Reason code
              </label>
              <select
                id="nr-reason"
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

          <label htmlFor="nr-note" className="mb-1.5 mt-4 block text-[13px] font-medium text-foreground">
            Note
          </label>
          <textarea
            id="nr-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
          />
        </fieldset>

        {/* ── Procedure ────────────────────────────────────────────────── */}
        <fieldset className="rounded-xl border border-border bg-card p-5">
          <legend className="px-1 text-[13px] font-semibold text-foreground">
            Checkout procedure
          </legend>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            The steps the customer sees on their dashboard. Edit them now or any time later.
          </p>
          <ProcedureEditor steps={procedure} onChange={setProcedure} />
        </fieldset>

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
            className="rounded-lg bg-primary px-4 py-2.5 text-[13.5px] font-semibold text-primary-foreground disabled:opacity-60"
          >
            {busy ? "Creating…" : "Create refund request"}
          </button>
          <Link
            to="/refunds"
            className="rounded-lg border border-border px-4 py-2.5 text-[13.5px] font-medium text-foreground hover:bg-muted"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}

/** The step list editor, shared by this screen and the edit panel. */
export function ProcedureEditor({
  steps,
  onChange,
}: {
  steps: readonly Draft[];
  onChange: (next: Draft[]) => void;
}) {
  const patch = (index: number, changes: Partial<Draft>) => {
    onChange(steps.map((s, i) => (i === index ? { ...s, ...changes } : s)));
  };

  return (
    <div className="mt-4 space-y-3">
      {steps.map((step, index) => (
        <div key={index} className="rounded-lg border border-border p-3">
          <div className="flex items-start gap-2">
            <span className="mt-2 text-[12px] font-mono text-muted-foreground">{index + 1}</span>
            <div className="min-w-0 flex-1 space-y-2">
              <input
                aria-label={`Step ${index + 1} title`}
                value={step.title}
                onChange={(e) => patch(index, { title: e.target.value })}
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-[13.5px] font-medium text-foreground outline-none focus:border-primary"
              />
              <input
                aria-label={`Step ${index + 1} detail`}
                value={step.detail}
                onChange={(e) => patch(index, { detail: e.target.value })}
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-[12.5px] text-muted-foreground outline-none focus:border-primary"
              />
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label={`Step ${index + 1} owner`}
                  value={step.owner}
                  onChange={(e) => patch(index, { owner: e.target.value as Draft["owner"] })}
                  className="rounded-md border border-border bg-background px-2 py-1 text-[12px] text-foreground outline-none focus:border-primary"
                >
                  <option value="customer">Customer does this</option>
                  <option value="merchant">We do this</option>
                </select>
                <select
                  aria-label={`Step ${index + 1} status`}
                  value={step.status}
                  onChange={(e) => patch(index, { status: e.target.value as Draft["status"] })}
                  className="rounded-md border border-border bg-background px-2 py-1 text-[12px] text-foreground outline-none focus:border-primary"
                >
                  <option value="pending">Pending</option>
                  <option value="in_progress">In progress</option>
                  <option value="done">Done</option>
                  <option value="blocked">Blocked</option>
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onChange(steps.filter((_, i) => i !== index))}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={`Remove step ${index + 1}`}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() =>
          onChange([
            ...steps,
            { title: "New step", detail: "", owner: "merchant", status: "pending", completedAt: null },
          ])
        }
        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-[13px] font-medium text-foreground hover:bg-muted"
      >
        <Plus size={14} aria-hidden="true" />
        Add step
      </button>
    </div>
  );
}

function ModeToggle<T extends string>({
  value,
  onChange,
  existingLabel,
  newLabel,
  existingDisabled,
}: {
  value: T;
  onChange: (v: T) => void;
  existingLabel: string;
  newLabel: string;
  existingDisabled?: boolean;
}) {
  return (
    <div className="mt-3 inline-flex rounded-lg border border-border p-0.5">
      <button
        type="button"
        disabled={existingDisabled}
        onClick={() => onChange("existing" as T)}
        className={`rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors disabled:opacity-40 ${
          value === "existing" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
        }`}
      >
        {existingLabel}
      </button>
      <button
        type="button"
        onClick={() => onChange("new" as T)}
        className={`rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
          value === "new" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
        }`}
      >
        {newLabel}
      </button>
    </div>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  required,
  hint,
  mono,
  step,
  min,
  max,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  hint?: string;
  mono?: boolean;
  step?: string;
  min?: string;
  max?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-foreground">
        {label}
      </label>
      <input
        id={id}
        type={type}
        step={step}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className={`w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 ${
          mono ? "font-mono" : ""
        }`}
      />
      {hint && <p className="mt-1.5 text-[12px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
