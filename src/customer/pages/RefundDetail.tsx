import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, CircleDashed, Loader2, MessageSquare } from "lucide-react";
import { provider } from "@/lib/providers";
import { useSession } from "@/lib/auth";
import { procedureProgress } from "@/lib/derive";
import { formatMinorUnits } from "@/lib/utils/money";
import { REASON_LABELS } from "@/lib/reasons";
import StatusPill from "@/components/ui/StatusPill";
import { CardSkeleton } from "@/components/ui/LoadingSkeleton";
import type {
  ActivityLogEntry,
  Charge,
  ProcedureStep,
  RefundRequest,
} from "@/lib/providers/types";

/**
 * One refund, from the customer's side.
 *
 * The procedure is the point of this screen: it says exactly what has happened,
 * what is next, and whose turn it is. A customer can tick off their own steps;
 * merchant steps are shown but not actionable here.
 */
export default function CustomerRefundDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useSession();
  const [request, setRequest] = useState<RefundRequest | null>(null);
  const [charge, setCharge] = useState<Charge | null>(null);
  const [history, setHistory] = useState<readonly ActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingStep, setSavingStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!id) return;
    const found = await provider.getRefundRequest(id as RefundRequest["id"]);
    // Scope check: the portal never renders a record belonging to someone else.
    if (!found || found.customerId !== user?.customerId) {
      setRequest(null);
      setLoading(false);
      return;
    }
    const [ch, log] = await Promise.all([
      provider.getCharge(found.chargeId),
      provider.listActivityLog({ entityType: "refund_request", entityId: found.id }),
    ]);
    setRequest(found);
    setCharge(ch);
    setHistory(log);
    setLoading(false);
  }, [id, user?.customerId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const completeStep = async (step: ProcedureStep) => {
    if (!request || step.owner !== "customer" || step.status === "done") return;
    setSavingStep(step.id);
    setError(null);
    try {
      const procedure = request.procedure.map((s) =>
        s.id === step.id
          ? { ...s, status: "done" as const, completedAt: new Date().toISOString() }
          : s,
      );
      await provider.updateRefundRequest({
        id: request.id,
        procedure,
        actorName: user?.name ?? "Customer",
        note: `Completed “${step.title}”`,
      });
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save that step.");
    } finally {
      setSavingStep(null);
    }
  };

  if (loading) return <CardSkeleton />;

  if (!request) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <p className="text-[14px] text-foreground">That refund request could not be found.</p>
        <Link to="/" className="mt-3 inline-block text-[13px] font-medium text-primary hover:underline">
          Back to dashboard
        </Link>
      </div>
    );
  }

  const progress = procedureProgress(request);
  const amount = request.approvedAmount ?? request.requestedAmount;

  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        Dashboard
      </Link>

      <header className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[13px] text-primary">{request.id}</span>
              <StatusPill status={request.status} />
            </div>
            <h1 className="mt-2 font-display text-[21px] font-bold tracking-tight text-foreground">
              {REASON_LABELS[request.reason]}
            </h1>
            {charge && (
              <p className="mt-1 text-[13px] text-muted-foreground">
                On {charge.description} ·{" "}
                {formatMinorUnits(charge.amount.amountMinor, charge.amount.currency)} paid{" "}
                {new Date(charge.createdAt).toLocaleDateString()}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="font-mono text-[22px] font-bold tabular-nums text-foreground">
              {formatMinorUnits(amount.amountMinor, amount.currency)}
            </p>
            <p className="text-[12px] text-muted-foreground">
              {request.approvedAmount ? "approved" : "requested"}
            </p>
          </div>
        </div>

        {request.approvedAmount &&
          request.approvedAmount.amountMinor < request.requestedAmount.amountMinor && (
            <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-[12.5px] text-muted-foreground">
              This was approved in part. You asked for{" "}
              {formatMinorUnits(
                request.requestedAmount.amountMinor,
                request.requestedAmount.currency,
              )}
              ; {formatMinorUnits(request.approvedAmount.amountMinor, request.approvedAmount.currency)}{" "}
              was approved.
            </p>
          )}
      </header>

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-foreground">What happens next</h2>
          <span className="text-[12.5px] tabular-nums text-muted-foreground">
            {progress.done} of {progress.total} done
          </span>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          >
            {error}
          </p>
        )}

        <ol className="mt-4 space-y-1">
          {request.procedure.map((step, i) => {
            const done = step.status === "done";
            const mine = step.owner === "customer";
            const actionable = mine && !done;
            return (
              <li
                key={step.id}
                className="flex gap-3 border-b border-border py-3.5 last:border-0"
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    done
                      ? "bg-emerald-500 text-white"
                      : actionable
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {done ? <Check size={13} aria-hidden="true" /> : i + 1}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`text-[14px] font-medium ${
                        done ? "text-muted-foreground line-through" : "text-foreground"
                      }`}
                    >
                      {step.title}
                    </p>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-medium uppercase tracking-wide text-muted-foreground">
                      {mine ? "You" : "Meridian"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
                    {step.detail}
                  </p>
                  {done && step.completedAt && (
                    <p className="mt-1 text-[11.5px] text-muted-foreground">
                      Completed {new Date(step.completedAt).toLocaleString()}
                    </p>
                  )}
                </div>

                {actionable && (
                  <button
                    onClick={() => completeStep(step)}
                    disabled={savingStep === step.id}
                    className="h-fit shrink-0 rounded-lg border border-border px-3 py-1.5 text-[12.5px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60"
                  >
                    {savingStep === step.id ? (
                      <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                    ) : (
                      "Mark done"
                    )}
                  </button>
                )}
                {!mine && !done && (
                  <CircleDashed
                    size={15}
                    className="mt-1 shrink-0 text-muted-foreground"
                    aria-label="Waiting on Meridian"
                  />
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-[15px] font-semibold text-foreground">History</h2>
        <ol className="mt-4 space-y-3">
          {history.map((entry) => (
            <li key={entry.id} className="flex gap-3">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
              <div>
                <p className="text-[13px] text-foreground">
                  <span className="font-medium">{entry.actor.name}</span>{" "}
                  <span className="text-muted-foreground">
                    {entry.fromStatus ? `${entry.fromStatus} → ${entry.toStatus}` : entry.toStatus}
                  </span>
                </p>
                {entry.note && (
                  <p className="text-[12.5px] text-muted-foreground">{entry.note}</p>
                )}
                <p className="text-[11.5px] text-muted-foreground">
                  {new Date(entry.createdAt).toLocaleString()}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <Link
        to="/messages"
        className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-[13.5px] font-medium text-foreground transition-colors hover:bg-muted"
      >
        <MessageSquare size={15} aria-hidden="true" />
        Message support about this refund
      </Link>
    </div>
  );
}
