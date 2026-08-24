// All monetary amounts are integers in minor units (cents).
// Never use floats for money. Balances are always DERIVED by summing transactions.

import type { DerivedMinor } from "../derive";
import type { Settings } from "../schema";

export type CurrencyCode = "USD" | "EUR" | "GBP" | "CAD" | "AUD" | "XAF";

export interface Money {
  readonly amountMinor: number; // integer, minor units
  readonly currency: CurrencyCode;
}

// Opaque-style branded IDs
export type ChargeId = string & { readonly _brand: "ChargeId" };
export type RefundRequestId = string & { readonly _brand: "RefundRequestId" };
export type RefundTransactionId = string & { readonly _brand: "RefundTransactionId" };
export type CustomerId = string & { readonly _brand: "CustomerId" };
export type OrderId = string & { readonly _brand: "OrderId" };
export type MerchantId = string & { readonly _brand: "MerchantId" };
export type SupportTicketId = string & { readonly _brand: "SupportTicketId" };
export type ActivityLogEntryId = string & { readonly _brand: "ActivityLogEntryId" };
export type UserId = string & { readonly _brand: "UserId" };

export function asChargeId(s: string): ChargeId { return s as ChargeId; }
export function asRefundRequestId(s: string): RefundRequestId { return s as RefundRequestId; }
export function asRefundTransactionId(s: string): RefundTransactionId { return s as RefundTransactionId; }
export function asCustomerId(s: string): CustomerId { return s as CustomerId; }
export function asOrderId(s: string): OrderId { return s as OrderId; }
export function asMerchantId(s: string): MerchantId { return s as MerchantId; }
export function asSupportTicketId(s: string): SupportTicketId { return s as SupportTicketId; }
export function asActivityLogEntryId(s: string): ActivityLogEntryId { return s as ActivityLogEntryId; }
export function asUserId(s: string): UserId { return s as UserId; }

// ── Enumerations ───────────────────────────────────────────────────────────────

export type ChargeStatus = "succeeded" | "pending" | "failed" | "refunded" | "partially_refunded";

export type RefundRequestStatus =
  | "requested"
  | "under_review"
  | "approved"
  | "processing"
  | "succeeded"
  | "declined"
  | "failed";

export type RefundReasonCode =
  | "duplicate"
  | "fraudulent"
  | "customer_request"
  | "product_not_received"
  | "product_unacceptable"
  | "subscription_canceled"
  | "order_change"
  | "other";

export type DeclineReasonCode =
  | "outside_refund_window"
  | "already_refunded"
  | "policy_violation"
  | "insufficient_evidence"
  | "other";

export type TicketStatus = "open" | "pending_merchant" | "pending_customer" | "resolved" | "closed";
export type TicketPriority = "low" | "normal" | "high" | "urgent";

export type ActorType = "merchant" | "system" | "customer" | "provider";

// ── State machine legal transitions ───────────────────────────────────────────
// Enforced in one place. Do not allow ad-hoc status mutations elsewhere.

export const LEGAL_TRANSITIONS: Record<RefundRequestStatus, readonly RefundRequestStatus[]> = {
  requested:    ["under_review"],
  under_review: ["approved", "declined"],
  approved:     ["processing"],
  processing:   ["succeeded", "failed"],
  succeeded:    [],
  declined:     [],
  failed:       ["processing"], // retry
};

export function assertLegalTransition(
  from: RefundRequestStatus,
  to: RefundRequestStatus,
): void {
  const allowed = LEGAL_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    throw new Error(`Illegal refund status transition: ${from} → ${to}`);
  }
}

// ── Core entities ──────────────────────────────────────────────────────────────

export interface Merchant {
  readonly id: MerchantId;
  readonly name: string;
  readonly email: string;
  readonly currency: CurrencyCode;
  readonly createdAt: string; // ISO 8601
}

export interface Customer {
  readonly id: CustomerId;
  readonly name: string;
  readonly email: string;
  readonly createdAt: string;
}

export interface Order {
  readonly id: OrderId;
  readonly customerId: CustomerId;
  readonly description: string;
  readonly lineItems: ReadonlyArray<{
    readonly sku: string;
    readonly name: string;
    readonly quantity: number;
    readonly unitPriceMinor: number;
    readonly currency: CurrencyCode;
  }>;
  readonly createdAt: string;
}

export interface Charge {
  readonly id: ChargeId;
  readonly orderId: OrderId;
  readonly customerId: CustomerId;
  readonly amount: Money;
  readonly status: ChargeStatus;
  readonly description: string;
  readonly providerReference: string;
  readonly createdAt: string;
  readonly settledAt: string | null;
}

/**
 * A step in the procedure a refund has to go through before money moves.
 *
 * This is the checklist the customer sees on their dashboard ("what do I still
 * have to do?") and the one the reviewer works down. Steps are ordinary data —
 * completing one records nothing financial, it only unblocks the approval.
 */
export type ProcedureStepStatus = "pending" | "in_progress" | "done" | "blocked";

export interface ProcedureStep {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  /** Who has to act. Drives the customer's "your turn" list. */
  readonly owner: "customer" | "merchant";
  readonly status: ProcedureStepStatus;
  readonly completedAt: string | null;
}

/** The steps a new request starts with when nobody specifies otherwise. */
export const DEFAULT_PROCEDURE: ReadonlyArray<Omit<ProcedureStep, "id">> = [
  {
    title: "Confirm the order details",
    detail: "Check the charge, the amount and the reason given match the order.",
    owner: "merchant",
    status: "pending",
    completedAt: null,
  },
  {
    title: "Provide evidence",
    detail: "Upload or describe proof of the issue — photos, tracking, or correspondence.",
    owner: "customer",
    status: "pending",
    completedAt: null,
  },
  {
    title: "Return the item",
    detail: "Send the item back if the goods are being returned, and share the tracking reference.",
    owner: "customer",
    status: "pending",
    completedAt: null,
  },
  {
    title: "Review and decide",
    detail: "Reviewer approves in full or in part, or declines with a reason code.",
    owner: "merchant",
    status: "pending",
    completedAt: null,
  },
  {
    title: "Settle to the original payment method",
    detail: "The refund transaction is written and the provider settles it back to the card.",
    owner: "merchant",
    status: "pending",
    completedAt: null,
  },
];

export interface RefundRequest {
  readonly id: RefundRequestId;
  readonly chargeId: ChargeId;
  readonly customerId: CustomerId;
  readonly requestedAmount: Money;
  /**
   * What the merchant actually approved — null until an approval happens, and
   * possibly less than `requestedAmount` on a partial. The customer's ask is
   * never rewritten, so the two figures stay separately auditable.
   */
  readonly approvedAmount: Money | null;
  readonly reason: RefundReasonCode;
  readonly customerNote: string;
  readonly status: RefundRequestStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly linkedTicketId: SupportTicketId | null;
  /** The checkout procedure for this refund — ordered, editable, customer-visible. */
  readonly procedure: ReadonlyArray<ProcedureStep>;
  /** True when the record was keyed in by the merchant rather than requested by a customer. */
  readonly createdByMerchant: boolean;
}

export interface RefundTransaction {
  readonly id: RefundTransactionId;
  readonly refundRequestId: RefundRequestId;
  readonly chargeId: ChargeId;
  readonly amount: Money; // DERIVED: must match approved amount on the request
  readonly providerReference: string;
  readonly createdAt: string;
  readonly settledAt: string | null;
}

// Immutable audit entry — append-only
export interface ActivityLogEntry {
  readonly id: ActivityLogEntryId;
  readonly entityType: "refund_request" | "charge" | "ticket" | "settings";
  readonly entityId: string;
  readonly actor: { readonly type: ActorType; readonly name: string };
  readonly fromStatus: string | null;
  readonly toStatus: string;
  readonly note: string | null;
  readonly createdAt: string;
}

export interface TicketMessage {
  readonly id: string;
  readonly ticketId: SupportTicketId;
  readonly authorType: ActorType;
  readonly authorName: string;
  readonly body: string;
  readonly createdAt: string;
}

export interface SupportTicket {
  readonly id: SupportTicketId;
  readonly refundRequestId: RefundRequestId | null;
  readonly customerId: CustomerId;
  readonly subject: string;
  readonly status: TicketStatus;
  readonly priority: TicketPriority;
  readonly messages: ReadonlyArray<TicketMessage>;
  readonly createdAt: string;
  readonly updatedAt: string;
  /**
   * Read marks, not unread counts. The count is derived by comparing these
   * against message timestamps, so the two can never disagree.
   */
  readonly merchantLastReadAt: string | null;
  readonly customerLastReadAt: string | null;
}

// ── Accounts ───────────────────────────────────────────────────────────────────

export type UserRole = "merchant" | "customer";

export interface AppUser {
  readonly id: UserId;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  /** Set for customers; the row their portal is scoped to. Null for merchants. */
  readonly customerId: CustomerId | null;
  readonly createdAt: string;
}

export interface SignUpParams {
  readonly email: string;
  readonly password: string;
  readonly name: string;
}

export interface SignInParams {
  readonly email: string;
  readonly password: string;
}

/** Thrown for bad credentials, duplicate signups, and the like. */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * The account was created, but there is no session yet because the address
 * still has to be confirmed.
 *
 * This is a success, not a failure — it is an exception only because `signUp`
 * has no user to return. UIs catch it specifically and show a "check your
 * inbox" state; treating it as a generic error would tell somebody their
 * signup failed when it actually worked.
 */
export class EmailConfirmationRequired extends AuthError {
  constructor(readonly email: string) {
    super("Almost there — confirm your email address to finish signing up.");
    this.name = "EmailConfirmationRequired";
  }
}

// ── Derived summary (never stored, always computed) ───────────────────────────

/**
 * Derived, never stored. The `DerivedMinor` brand means these fields can only
 * be filled by the summing functions in `@/lib/derive` — a literal number is a
 * type error, so no code path can set a balance directly.
 */
export interface BalanceSummary {
  readonly grossSalesMinor: DerivedMinor;    // sum of settled charges
  readonly totalRefundedMinor: DerivedMinor; // sum of settled refund transactions
  readonly netRevenueMinor: DerivedMinor;    // grossSales - totalRefunded
  readonly refundRatePercent: number;        // totalRefunded / grossSales * 100
  readonly pendingRefundCount: number;
  readonly currency: CurrencyCode;
}

// ── Provider interface (never use MockProvider directly in UI code) ────────────

export interface DateRange {
  readonly from: string; // ISO 8601 date
  readonly to: string;   // ISO 8601 date
}

export interface ListChargesOptions {
  readonly range?: DateRange;
  readonly customerId?: CustomerId;
  readonly status?: ChargeStatus;
}

export interface ListRefundRequestsOptions {
  readonly range?: DateRange;
  readonly status?: RefundRequestStatus;
  readonly customerId?: CustomerId;
  readonly reason?: RefundReasonCode;
}

export interface CreateRefundParams {
  readonly refundRequestId: RefundRequestId;
  readonly chargeId: ChargeId;
  /** Integer, minor units. Must not exceed the charge's remaining refundable. */
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
  readonly reason: RefundReasonCode;
  readonly note?: string;
}

export interface ApproveRefundParams {
  readonly refundRequestId: RefundRequestId;
  readonly amountMinor: number;
  readonly reason: RefundReasonCode;
  readonly note?: string;
  readonly actorName: string;
}

/**
 * Approving is not a status flip — it writes a refund transaction. The caller
 * gets both back so the UI can show the resulting ledger entry immediately.
 */
export interface ApproveRefundResult {
  readonly request: RefundRequest;
  readonly transaction: RefundTransaction;
}

export interface DeclineRefundParams {
  readonly refundRequestId: RefundRequestId;
  readonly reason: DeclineReasonCode;
  readonly note?: string;
  readonly actorName: string;
}

export interface CreateCustomerParams {
  readonly name: string;
  readonly email: string;
}

export interface CreateChargeParams {
  readonly customerId: CustomerId;
  readonly description: string;
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
  readonly providerReference?: string;
  /** Defaults to now. Set it back-dated when keying in a historic order. */
  readonly createdAt?: string;
  readonly status?: ChargeStatus;
  readonly lineItems?: Order["lineItems"];
}

export interface CreateRefundRequestParams {
  readonly chargeId: ChargeId;
  readonly customerId: CustomerId;
  readonly requestedAmountMinor: number;
  readonly currency: CurrencyCode;
  readonly reason: RefundReasonCode;
  readonly customerNote: string;
  /** Omit to start from DEFAULT_PROCEDURE. */
  readonly procedure?: ReadonlyArray<Omit<ProcedureStep, "id">>;
  readonly linkedTicketId?: SupportTicketId | null;
  readonly actorName: string;
  readonly actorType?: ActorType;
}

/**
 * Every field here is an *input* to a decision, never a settled figure.
 *
 * `requestedAmountMinor` is what the customer asked for; it can be corrected
 * while the request is open. It is refused once a refund transaction exists,
 * because the totals are sums over those transactions — rewriting the ask
 * after settlement would let a screen disagree with the ledger. Corrections
 * after settlement are a new request, not an edit.
 */
export interface UpdateRefundRequestParams {
  readonly id: RefundRequestId;
  readonly requestedAmountMinor?: number;
  readonly reason?: RefundReasonCode;
  readonly customerNote?: string;
  readonly procedure?: ReadonlyArray<ProcedureStep>;
  readonly linkedTicketId?: SupportTicketId | null;
  readonly actorName: string;
  readonly note?: string;
}

export interface SetRefundStatusParams {
  readonly id: RefundRequestId;
  readonly to: RefundRequestStatus;
  readonly actorName: string;
  readonly note?: string;
  /** Required when moving to `approved`; that path writes a transaction. */
  readonly approveAmountMinor?: number;
  readonly reason?: RefundReasonCode;
  readonly declineReason?: DeclineReasonCode;
}

export interface CreateTicketParams {
  readonly customerId: CustomerId;
  readonly subject: string;
  readonly body: string;
  readonly priority?: TicketPriority;
  readonly refundRequestId?: RefundRequestId | null;
  readonly authorType: ActorType;
  readonly authorName: string;
}

export interface PaymentProvider {
  // Accounts. The portal and the console both authenticate through here, so
  // swapping this adapter for Supabase swaps the auth with it.
  signUp(params: SignUpParams): Promise<AppUser>;
  signIn(params: SignInParams): Promise<AppUser>;
  signOut(): Promise<void>;
  getCurrentUser(): Promise<AppUser | null>;

  // Merchant
  getMerchant(): Promise<Merchant>;

  // Charges
  listCharges(options?: ListChargesOptions): Promise<ReadonlyArray<Charge>>;
  getCharge(id: ChargeId): Promise<Charge | null>;

  // Orders (line items back the per-product analytics)
  listOrders(): Promise<ReadonlyArray<Order>>;
  getOrder(id: OrderId): Promise<Order | null>;

  // Customers
  listCustomers(): Promise<ReadonlyArray<Customer>>;
  getCustomer(id: CustomerId): Promise<Customer | null>;
  createCustomer(params: CreateCustomerParams): Promise<Customer>;

  /** Keys in a charge by hand — the merchant's own record of what was paid. */
  createCharge(params: CreateChargeParams): Promise<Charge>;

  // Refund requests
  listRefundRequests(options?: ListRefundRequestsOptions): Promise<ReadonlyArray<RefundRequest>>;
  getRefundRequest(id: RefundRequestId): Promise<RefundRequest | null>;
  createRefundRequest(params: CreateRefundRequestParams): Promise<RefundRequest>;
  /** Edits the inputs to a decision. Refuses anything that would move settled money. */
  updateRefundRequest(params: UpdateRefundRequestParams): Promise<RefundRequest>;
  /** Moves status through the legal transition table — never an arbitrary set. */
  setRefundStatus(params: SetRefundStatusParams): Promise<RefundRequest>;

  // Refund transactions (settled outcomes — used for derived totals)
  listRefundTransactions(range?: DateRange): Promise<ReadonlyArray<RefundTransaction>>;
  getRefundTransaction(id: RefundTransactionId): Promise<RefundTransaction | null>;

  /**
   * Writes a refund transaction against a charge. This is the ONLY way money
   * moves in this app: totals recompute from the returned record. It cannot
   * over-refund a charge — the remaining refundable amount is itself derived
   * from the existing transactions for that charge.
   */
  createRefund(params: CreateRefundParams): Promise<RefundTransaction>;

  // State machine actions
  approveRefund(params: ApproveRefundParams): Promise<ApproveRefundResult>;
  declineRefund(params: DeclineRefundParams): Promise<RefundRequest>;
  retryRefund(refundRequestId: RefundRequestId, actorName: string): Promise<RefundRequest>;
  /** processing -> succeeded | failed, as reported back by the payment provider. */
  settleRefund(refundRequestId: RefundRequestId, outcome: "succeeded" | "failed"): Promise<RefundRequest>;

  // Derived balance summary — never store, always compute from transactions
  getBalanceSummary(range?: DateRange): Promise<BalanceSummary>;

  // Activity log (append-only)
  listActivityLog(options?: {
    entityType?: ActivityLogEntry["entityType"];
    entityId?: string;
    actorType?: ActorType;
  }): Promise<ReadonlyArray<ActivityLogEntry>>;

  // Support conversations
  listSupportTickets(options?: { customerId?: CustomerId }): Promise<ReadonlyArray<SupportTicket>>;
  getSupportTicket(id: SupportTicketId): Promise<SupportTicket | null>;
  createSupportTicket(params: CreateTicketParams): Promise<SupportTicket>;
  addTicketMessage(
    ticketId: SupportTicketId,
    body: string,
    actorName: string,
    authorType?: ActorType,
  ): Promise<SupportTicket>;
  setTicketStatus(id: SupportTicketId, status: TicketStatus, actorName: string): Promise<SupportTicket>;
  /** Stamps a read mark so unread counts (derived) go quiet for that side. */
  markTicketRead(id: SupportTicketId, side: "merchant" | "customer"): Promise<SupportTicket>;

  // Merchant settings
  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings, actorName: string): Promise<Settings>;
}
