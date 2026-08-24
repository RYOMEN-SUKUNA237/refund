/**
 * THE derivation layer.
 *
 * Every monetary total displayed anywhere in this app is produced here, by
 * summing settled records. Balances are never stored, never written, never
 * edited — they are a pure function of the transaction ledger.
 *
 * This is enforced in the type system. `DerivedMinor` is a branded integer and
 * this module exports NO way to turn a plain `number` into one: the only
 * constructors take arrays of `Charge` / `RefundTransaction` records. So a
 * component, form, or future API route cannot produce a balance without
 * summing the ledger — `{ grossSalesMinor: 50000 }` does not typecheck.
 */

import type {
  ActivityLogEntry,
  BalanceSummary,
  Charge,
  ChargeId,
  Customer,
  CustomerId,
  CurrencyCode,
  DateRange,
  Order,
  RefundReasonCode,
  RefundRequest,
  RefundTransaction,
  ActorType,
  ProcedureStep,
  SupportTicket,
} from "./providers/types";

// ── The brand ─────────────────────────────────────────────────────────────────

declare const DERIVED: unique symbol;

/** An integer in minor units that provably came from summing settled records. */
export type DerivedMinor = number & { readonly [DERIVED]: "derived" };

/**
 * The ONLY brander, and it is deliberately not exported. Every exported
 * function below reaches a `DerivedMinor` by way of actual records.
 */
function derived(amountMinor: number): DerivedMinor {
  return amountMinor as DerivedMinor;
}

/** Zero is the identity of an empty ledger — safe to hand out. */
export const ZERO_DERIVED: DerivedMinor = derived(0);

// ── Ledger predicates ─────────────────────────────────────────────────────────

/** Charges that actually took money: settled, and not failed or pending. */
export function settledCharges(charges: readonly Charge[]): readonly Charge[] {
  return charges.filter(
    (c) =>
      c.settledAt !== null &&
      (c.status === "succeeded" || c.status === "refunded" || c.status === "partially_refunded"),
  );
}

/** Refund transactions that actually returned money. In-flight ones do not count. */
export function settledRefunds(
  transactions: readonly RefundTransaction[],
): readonly RefundTransaction[] {
  return transactions.filter((t) => t.settledAt !== null);
}

export function inRange(isoDate: string, range?: DateRange): boolean {
  if (!range) return true;
  return isoDate >= range.from && isoDate <= `${range.to}T23:59:59.999Z`;
}

/** Refund requests still consuming merchant attention. */
export const PENDING_STATUSES = ["requested", "under_review", "approved", "processing"] as const;

export function isPending(request: RefundRequest): boolean {
  return (PENDING_STATUSES as readonly string[]).includes(request.status);
}

// ── Sum primitives — the only doors into `DerivedMinor` ───────────────────────

/** Gross sales = sum of settled charges. Pass the charges; get the total. */
export function sumCharges(charges: readonly Charge[]): DerivedMinor {
  return derived(settledCharges(charges).reduce((sum, c) => sum + c.amount.amountMinor, 0));
}

/** Refunded total = sum of settled refund transactions. */
export function sumRefunds(transactions: readonly RefundTransaction[]): DerivedMinor {
  return derived(settledRefunds(transactions).reduce((sum, t) => sum + t.amount.amountMinor, 0));
}

/** Net = gross minus refunded. Both operands must themselves be derived. */
export function netOf(gross: DerivedMinor, refunded: DerivedMinor): DerivedMinor {
  return derived(gross - refunded);
}

/** Refund rate as a percentage of gross sales. Guards divide-by-zero. */
export function refundRatePercent(gross: DerivedMinor, refunded: DerivedMinor): number {
  return gross > 0 ? (refunded / gross) * 100 : 0;
}

// ── Per-charge derivations ────────────────────────────────────────────────────

/** How much of one charge has already been returned. */
export function refundedForCharge(
  chargeId: ChargeId,
  transactions: readonly RefundTransaction[],
): DerivedMinor {
  return sumRefunds(transactions.filter((t) => t.chargeId === chargeId));
}

/**
 * How much of a charge may still be refunded. The refund form reads its
 * maximum from here, so a partial refund can never over-return a charge.
 */
export function remainingRefundable(
  charge: Charge,
  transactions: readonly RefundTransaction[],
): DerivedMinor {
  const already = refundedForCharge(charge.id, transactions);
  const remaining = charge.amount.amountMinor - already;
  return derived(remaining > 0 ? remaining : 0);
}

/** Charge status implied by the ledger — again derived, never stored by hand. */
export function impliedChargeStatus(
  charge: Charge,
  transactions: readonly RefundTransaction[],
): Charge["status"] {
  if (charge.status === "failed" || charge.status === "pending") return charge.status;
  const already = refundedForCharge(charge.id, transactions);
  if (already <= 0) return "succeeded";
  if (already >= charge.amount.amountMinor) return "refunded";
  return "partially_refunded";
}

// ── Balance summary ───────────────────────────────────────────────────────────

export function deriveBalanceSummary(input: {
  readonly charges: readonly Charge[];
  readonly transactions: readonly RefundTransaction[];
  readonly requests: readonly RefundRequest[];
  readonly currency: CurrencyCode;
  readonly range?: DateRange;
}): BalanceSummary {
  const { charges, transactions, requests, currency, range } = input;

  const gross = sumCharges(charges.filter((c) => inRange(c.settledAt ?? c.createdAt, range)));
  const refunded = sumRefunds(
    transactions.filter((t) => inRange(t.settledAt ?? t.createdAt, range)),
  );

  return {
    grossSalesMinor: gross,
    totalRefundedMinor: refunded,
    netRevenueMinor: netOf(gross, refunded),
    refundRatePercent: refundRatePercent(gross, refunded),
    pendingRefundCount: requests.filter(isPending).length,
    currency,
  };
}

// ── Time buckets ──────────────────────────────────────────────────────────────

export interface MonthlyTotals {
  readonly monthKey: string; // "YYYY-MM"
  readonly grossMinor: DerivedMinor;
  readonly refundedMinor: DerivedMinor;
  readonly refundRatePercent: number;
}

function monthKeyOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** Gross sales vs refunds, bucketed by settlement month. */
export function deriveMonthlyTotals(
  charges: readonly Charge[],
  transactions: readonly RefundTransaction[],
  monthKeys: readonly string[],
): readonly MonthlyTotals[] {
  const settledCh = settledCharges(charges);
  const settledTx = settledRefunds(transactions);

  return monthKeys.map((monthKey) => {
    const gross = sumCharges(
      settledCh.filter((c) => monthKeyOf(c.settledAt ?? c.createdAt) === monthKey),
    );
    const refunded = sumRefunds(
      settledTx.filter((t) => monthKeyOf(t.settledAt ?? t.createdAt) === monthKey),
    );
    return {
      monthKey,
      grossMinor: gross,
      refundedMinor: refunded,
      refundRatePercent: refundRatePercent(gross, refunded),
    };
  });
}

// ── Reason breakdown ──────────────────────────────────────────────────────────

export interface ReasonSlice {
  readonly reason: RefundReasonCode;
  readonly count: number;
  readonly amountMinor: number;
}

export function deriveReasonBreakdown(requests: readonly RefundRequest[]): readonly ReasonSlice[] {
  const byReason = new Map<RefundReasonCode, { count: number; amountMinor: number }>();
  for (const r of requests) {
    const acc = byReason.get(r.reason) ?? { count: 0, amountMinor: 0 };
    byReason.set(r.reason, {
      count: acc.count + 1,
      amountMinor: acc.amountMinor + r.requestedAmount.amountMinor,
    });
  }
  return [...byReason.entries()]
    .map(([reason, v]) => ({ reason, count: v.count, amountMinor: v.amountMinor }))
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

/** Reason counts per month — the stacked "reasons over time" series. */
export function deriveReasonsOverTime(
  requests: readonly RefundRequest[],
  monthKeys: readonly string[],
): ReadonlyArray<{ monthKey: string; counts: Readonly<Record<string, number>> }> {
  return monthKeys.map((monthKey) => {
    const counts: Record<string, number> = {};
    for (const r of requests) {
      if (monthKeyOf(r.createdAt) !== monthKey) continue;
      counts[r.reason] = (counts[r.reason] ?? 0) + 1;
    }
    return { monthKey, counts };
  });
}

// ── Customer derivations ──────────────────────────────────────────────────────

export interface CustomerStats {
  readonly customer: Customer;
  readonly lifetimeSpendMinor: DerivedMinor;
  readonly refundedMinor: DerivedMinor;
  readonly netSpendMinor: DerivedMinor;
  readonly chargeCount: number;
  /** Refund requests this customer raised, whatever their outcome. */
  readonly requestCount: number;
  /** Refunds that actually settled — the count behind `refundedMinor`. */
  readonly settledRefundCount: number;
  readonly refundRatePercent: number;
  /** A signal surfaced to the merchant — never an automated block. */
  readonly anomalous: boolean;
}

/** Rate above which a customer is flagged for a human to look at. */
export const ANOMALY_RATE_THRESHOLD = 40;
/** Below this many settled refunds, a high rate is just small-sample noise. */
export const ANOMALY_MIN_REFUNDS = 2;

export function deriveCustomerStats(
  customers: readonly Customer[],
  charges: readonly Charge[],
  requests: readonly RefundRequest[],
  transactions: readonly RefundTransaction[],
): readonly CustomerStats[] {
  const chargesByCustomer = new Map<CustomerId, Charge[]>();
  for (const c of settledCharges(charges)) {
    const list = chargesByCustomer.get(c.customerId) ?? [];
    list.push(c);
    chargesByCustomer.set(c.customerId, list);
  }

  return customers.map((customer) => {
    const custCharges = chargesByCustomer.get(customer.id) ?? [];
    const chargeIds = new Set<string>(custCharges.map((c) => c.id));
    const custTxns = settledRefunds(transactions).filter((t) => chargeIds.has(t.chargeId));
    const custRequests = requests.filter((r) => r.customerId === customer.id);

    const lifetime = sumCharges(custCharges);
    const refunded = sumRefunds(custTxns);
    const rate = refundRatePercent(lifetime, refunded);

    return {
      customer,
      lifetimeSpendMinor: lifetime,
      refundedMinor: refunded,
      netSpendMinor: netOf(lifetime, refunded),
      chargeCount: custCharges.length,
      requestCount: custRequests.length,
      settledRefundCount: custTxns.length,
      refundRatePercent: rate,
      anomalous: rate >= ANOMALY_RATE_THRESHOLD && custTxns.length >= ANOMALY_MIN_REFUNDS,
    };
  });
}

// ── Product derivations ───────────────────────────────────────────────────────

export interface ProductRefundStats {
  readonly sku: string;
  readonly name: string;
  readonly grossMinor: DerivedMinor;
  readonly refundedMinor: DerivedMinor;
  readonly refundRatePercent: number;
  readonly unitsSold: number;
}

/**
 * Refund rate per product.
 *
 * A refund is issued against a charge, not a line item, so a refund on a
 * multi-item order is attributed to that order's SKUs in proportion to their
 * share of the order total. Integer math throughout; the rounding remainder
 * lands on the largest line so attributed refunds still sum to the ledger.
 */
export function deriveProductRefundStats(
  orders: readonly Order[],
  charges: readonly Charge[],
  transactions: readonly RefundTransaction[],
): readonly ProductRefundStats[] {
  const ordersById = new Map(orders.map((o) => [o.id, o]));
  const acc = new Map<string, { name: string; gross: number; refunded: number; units: number }>();

  for (const charge of settledCharges(charges)) {
    const order = ordersById.get(charge.orderId);
    if (!order || order.lineItems.length === 0) continue;

    const lineTotals = order.lineItems.map((li) => li.unitPriceMinor * li.quantity);
    const orderTotal = lineTotals.reduce((s, v) => s + v, 0);
    if (orderTotal <= 0) continue;

    const chargeRefunded = refundedForCharge(charge.id, transactions);

    // Proportional attribution with the remainder pinned to the largest line.
    const attributed = lineTotals.map((lt) => Math.floor((chargeRefunded * lt) / orderTotal));
    const remainder = chargeRefunded - attributed.reduce((s, v) => s + v, 0);
    if (remainder > 0) {
      let largest = 0;
      for (let i = 1; i < lineTotals.length; i++) {
        if (lineTotals[i] > lineTotals[largest]) largest = i;
      }
      attributed[largest] += remainder;
    }

    order.lineItems.forEach((li, i) => {
      const cur = acc.get(li.sku) ?? { name: li.name, gross: 0, refunded: 0, units: 0 };
      acc.set(li.sku, {
        name: cur.name,
        gross: cur.gross + lineTotals[i],
        refunded: cur.refunded + attributed[i],
        units: cur.units + li.quantity,
      });
    });
  }

  return [...acc.entries()]
    .map(([sku, v]) => ({
      sku,
      name: v.name,
      grossMinor: derived(v.gross),
      refundedMinor: derived(v.refunded),
      refundRatePercent: v.gross > 0 ? (v.refunded / v.gross) * 100 : 0,
      unitsSold: v.units,
    }))
    .sort((a, b) => b.refundRatePercent - a.refundRatePercent);
}

// ── Resolution time ───────────────────────────────────────────────────────────

const TERMINAL_STATUSES = ["succeeded", "declined"] as const;

export function isResolved(request: RefundRequest): boolean {
  return (TERMINAL_STATUSES as readonly string[]).includes(request.status);
}

/**
 * Hours from request creation to the log entry that put it in a terminal
 * state. Falls back to `updatedAt` when the audit trail predates the request.
 */
export function resolutionHours(
  request: RefundRequest,
  log: readonly ActivityLogEntry[],
): number | null {
  if (!isResolved(request)) return null;

  const terminalEntry = log
    .filter(
      (e) =>
        e.entityType === "refund_request" &&
        e.entityId === request.id &&
        (TERMINAL_STATUSES as readonly string[]).includes(e.toStatus),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];

  const resolvedAt = terminalEntry?.createdAt ?? request.updatedAt;
  const ms = new Date(resolvedAt).getTime() - new Date(request.createdAt).getTime();
  return ms > 0 ? ms / 3_600_000 : 0;
}

/** Mean hours to resolve, across everything that reached a terminal state. */
export function averageResolutionHours(
  requests: readonly RefundRequest[],
  log: readonly ActivityLogEntry[],
): number | null {
  const hours = requests
    .map((r) => resolutionHours(r, log))
    .filter((h): h is number => h !== null);
  if (hours.length === 0) return null;
  return hours.reduce((s, h) => s + h, 0) / hours.length;
}

export interface ResolutionBucket {
  readonly label: string;
  readonly count: number;
}

const RESOLUTION_BUCKETS: ReadonlyArray<{ label: string; maxHours: number }> = [
  { label: "< 6h", maxHours: 6 },
  { label: "6–24h", maxHours: 24 },
  { label: "1–3d", maxHours: 72 },
  { label: "3–7d", maxHours: 168 },
  { label: "> 7d", maxHours: Number.POSITIVE_INFINITY },
];

export function deriveResolutionDistribution(
  requests: readonly RefundRequest[],
  log: readonly ActivityLogEntry[],
): readonly ResolutionBucket[] {
  const counts = RESOLUTION_BUCKETS.map(() => 0);
  for (const r of requests) {
    const h = resolutionHours(r, log);
    if (h === null) continue;
    const idx = RESOLUTION_BUCKETS.findIndex((b) => h < b.maxHours);
    counts[idx === -1 ? counts.length - 1 : idx] += 1;
  }
  return RESOLUTION_BUCKETS.map((b, i) => ({ label: b.label, count: counts[i] }));
}

// ── Conversations ─────────────────────────────────────────────────────────────

/**
 * Unread messages for one side of a conversation.
 *
 * Derived by comparing that side's read mark against message timestamps, the
 * same way balances are derived from transactions: a stored counter and the
 * messages could drift apart, a comparison cannot.
 */
export function unreadCount(
  ticket: SupportTicket,
  side: "merchant" | "customer",
): number {
  const readAt = side === "merchant" ? ticket.merchantLastReadAt : ticket.customerLastReadAt;
  const fromOther: ActorType[] = side === "merchant" ? ["customer"] : ["merchant", "system", "provider"];
  return ticket.messages.filter(
    (m) => fromOther.includes(m.authorType) && (!readAt || m.createdAt > readAt),
  ).length;
}

/** Total unread across a list — the badge on the Messages nav item. */
export function totalUnread(
  tickets: readonly SupportTicket[],
  side: "merchant" | "customer",
): number {
  return tickets.reduce((sum, t) => sum + unreadCount(t, side), 0);
}

/** How far through its procedure a refund has got. */
export function procedureProgress(request: RefundRequest): {
  readonly done: number;
  readonly total: number;
  readonly percent: number;
  readonly nextForCustomer: ProcedureStep | null;
} {
  const total = request.procedure.length;
  const done = request.procedure.filter((s) => s.status === "done").length;
  const nextForCustomer =
    request.procedure.find((s) => s.owner === "customer" && s.status !== "done") ?? null;
  return {
    done,
    total,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
    nextForCustomer,
  };
}
