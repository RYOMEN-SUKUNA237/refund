import {
  assertLegalTransition,
  asActivityLogEntryId,
  asChargeId,
  asCustomerId,
  asMerchantId,
  asOrderId,
  asRefundRequestId,
  asRefundTransactionId,
  asSupportTicketId,
  asUserId,
  AuthError,
  DEFAULT_PROCEDURE,
  type ActivityLogEntry,
  type ActorType,
  type AppUser,
  type ApproveRefundParams,
  type ApproveRefundResult,
  type BalanceSummary,
  type Charge,
  type ChargeId,
  type CreateChargeParams,
  type CreateCustomerParams,
  type CreateRefundParams,
  type CreateRefundRequestParams,
  type CreateTicketParams,
  type CurrencyCode,
  type Customer,
  type CustomerId,
  type DateRange,
  type DeclineRefundParams,
  type ListChargesOptions,
  type ListRefundRequestsOptions,
  type Merchant,
  type Order,
  type OrderId,
  type PaymentProvider,
  type ProcedureStep,
  type RefundRequest,
  type RefundRequestId,
  type RefundRequestStatus,
  type RefundTransaction,
  type RefundTransactionId,
  type SignInParams,
  type SignUpParams,
  type SupportTicket,
  type SupportTicketId,
  type TicketMessage,
  type TicketStatus,
  type SetRefundStatusParams,
  type UpdateRefundRequestParams,
} from "./types";
import {
  deriveBalanceSummary,
  impliedChargeStatus,
  // One definition of the date-range rule, shared with every screen that
  // filters by date. A second copy here drifted: it compared a full timestamp
  // against a date-only bound, so anything written today fell outside "today".
  inRange,
  remainingRefundable,
} from "../derive";
import type { Settings } from "../schema";

/**
 * The local adapter.
 *
 * It implements the whole `PaymentProvider` surface against browser storage and
 * it **starts completely empty** — there is no seed data anywhere in this file.
 * Every customer, charge, refund and conversation in the app got there because
 * somebody created it. That is deliberate: a demo full of invented records
 * teaches you nothing about whether the write paths work.
 *
 * It is also the reference implementation of the app's invariants, and the
 * Supabase adapter has to match it:
 *
 *  - Money is integer minor units. No floats, anywhere.
 *  - Balances are never stored. `getBalanceSummary` sums transactions on read.
 *  - Status only moves through `LEGAL_TRANSITIONS`, via one private method.
 *  - Approving writes a refund transaction. Nothing else moves money.
 *  - A charge cannot be over-refunded: the ceiling is derived from the ledger.
 *  - The activity log is append-only; nothing in here ever mutates an entry.
 */

const STORAGE_KEY = "meridian.db.v1";
const SESSION_KEY = "meridian.session.v1";

interface StoredUser extends AppUser {
  /** SHA-256 of `salt + password`. See `hashPassword` for what this is and isn't. */
  readonly passwordHash: string;
  readonly salt: string;
}

interface Db {
  users: StoredUser[];
  merchant: Merchant | null;
  customers: Customer[];
  orders: Order[];
  charges: Charge[];
  requests: RefundRequest[];
  transactions: RefundTransaction[];
  activity: ActivityLogEntry[];
  tickets: SupportTicket[];
  settings: Settings | null;
  seq: Record<string, number>;
}

const DEFAULT_SETTINGS: Settings = {
  autoApproveThresholdMinor: 0,
  refundWindowDays: 30,
  requiredReasonCodes: ["fraudulent", "duplicate"],
  notifyOnNewRequest: true,
  notifyOnStatusChange: true,
  notifyOnHighValue: true,
  highValueThresholdMinor: 50000,
};

function emptyDb(): Db {
  return {
    users: [],
    merchant: null,
    customers: [],
    orders: [],
    charges: [],
    requests: [],
    transactions: [],
    activity: [],
    tickets: [],
    settings: null,
    seq: {},
  };
}

function load(): Db {
  if (typeof window === "undefined") return emptyDb();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyDb();
    return { ...emptyDb(), ...(JSON.parse(raw) as Partial<Db>) };
  } catch {
    // Corrupt or unreadable storage starts over rather than crashing the app.
    return emptyDb();
  }
}

let db: Db = load();

function save(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Private mode, quota, or storage disabled. The session still works in
    // memory; it just will not survive a reload.
  }
}

/**
 * Timestamps are UTC with milliseconds, and that matters twice over.
 *
 * These strings are compared lexicographically all over the app — to sort
 * lists, and to decide whether a message arrived after a read mark. `formatISO`
 * writes a local offset ("+01:00"), so two records written in different zones
 * would sort by their wall clocks rather than the actual instants. It also
 * truncates to whole seconds, which made a reply sent in the same second as
 * the message it answered compare as "not newer" — the unread badge stayed at
 * zero. `toISOString` is UTC to the millisecond and has neither problem.
 */
function now(): string {
  return new Date().toISOString();
}

function nextId(prefix: string): string {
  const n = (db.seq[prefix] ?? 0) + 1;
  db.seq[prefix] = n;
  return `${prefix}_${String(n).padStart(3, "0")}`;
}

/**
 * Password hashing, with an honest caveat.
 *
 * This is SHA-256 over a per-user random salt. It keeps plaintext passwords out
 * of storage, which is worth doing, but it is not a password KDF and a browser
 * cannot keep a secret from its own user anyway. Real authentication arrives
 * with Supabase Auth, which this adapter's `signIn`/`signUp` shape already
 * matches — swapping the adapter swaps the auth.
 */
async function hashPassword(password: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomSalt(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function logEntry(
  entityType: ActivityLogEntry["entityType"],
  entityId: string,
  actorType: ActorType,
  actorName: string,
  fromStatus: string | null,
  toStatus: string,
  note: string | null,
): ActivityLogEntry {
  return {
    id: asActivityLogEntryId(nextId("log")),
    entityType,
    entityId,
    actor: { type: actorType, name: actorName },
    fromStatus,
    toStatus,
    note,
    createdAt: now(),
  };
}

function withIds(steps: ReadonlyArray<Omit<ProcedureStep, "id">>): ProcedureStep[] {
  return steps.map((s) => ({ ...s, id: nextId("step") }));
}

class LocalProvider implements PaymentProvider {
  // ── Accounts ────────────────────────────────────────────────────────────

  async signUp({ email, password, name }: SignUpParams): Promise<AppUser> {
    const normalised = email.trim().toLowerCase();
    if (!normalised || !password) throw new AuthError("Email and password are required.");
    if (password.length < 8) throw new AuthError("Password must be at least 8 characters.");
    if (db.users.some((u) => u.email === normalised)) {
      throw new AuthError("An account with that email already exists.");
    }

    // A customer account gets a customer row, because everything in the portal
    // is scoped to one. Reuse an existing row if the merchant already keyed in
    // this person by email.
    let customer = db.customers.find((c) => c.email.toLowerCase() === normalised);
    if (!customer) {
      customer = {
        id: asCustomerId(nextId("cust")),
        name: name.trim() || normalised,
        email: normalised,
        createdAt: now(),
      };
      db.customers.push(customer);
    }

    const salt = randomSalt();
    const user: StoredUser = {
      id: asUserId(nextId("usr")),
      email: normalised,
      name: name.trim() || normalised,
      role: "customer",
      customerId: customer.id,
      createdAt: now(),
      passwordHash: await hashPassword(password, salt),
      salt,
    };
    db.users.push(user);
    save();

    window.localStorage.setItem(SESSION_KEY, user.id);
    return stripSecrets(user);
  }

  async signIn({ email, password }: SignInParams): Promise<AppUser> {
    const normalised = email.trim().toLowerCase();
    const user = db.users.find((u) => u.email === normalised);
    if (!user) throw new AuthError("No account found for that email.");
    const hash = await hashPassword(password, user.salt);
    if (hash !== user.passwordHash) throw new AuthError("That password is not correct.");
    window.localStorage.setItem(SESSION_KEY, user.id);
    return stripSecrets(user);
  }

  async signOut(): Promise<void> {
    window.localStorage.removeItem(SESSION_KEY);
  }

  async getCurrentUser(): Promise<AppUser | null> {
    const id = typeof window === "undefined" ? null : window.localStorage.getItem(SESSION_KEY);
    if (!id) return null;
    const user = db.users.find((u) => u.id === id);
    return user ? stripSecrets(user) : null;
  }

  // ── Merchant ────────────────────────────────────────────────────────────

  async getMerchant(): Promise<Merchant> {
    if (!db.merchant) {
      db.merchant = {
        id: asMerchantId(nextId("mrch")),
        name: "Your store",
        email: "",
        currency: "USD",
        createdAt: now(),
      };
      save();
    }
    return db.merchant;
  }

  // ── Customers ───────────────────────────────────────────────────────────

  async listCustomers(): Promise<ReadonlyArray<Customer>> {
    return [...db.customers].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getCustomer(id: CustomerId): Promise<Customer | null> {
    return db.customers.find((c) => c.id === id) ?? null;
  }

  async createCustomer({ name, email }: CreateCustomerParams): Promise<Customer> {
    const normalised = email.trim().toLowerCase();
    const existing = db.customers.find((c) => c.email.toLowerCase() === normalised);
    if (existing) return existing;
    const customer: Customer = {
      id: asCustomerId(nextId("cust")),
      name: name.trim(),
      email: normalised,
      createdAt: now(),
    };
    db.customers.push(customer);
    save();
    return customer;
  }

  // ── Charges & orders ────────────────────────────────────────────────────

  async listCharges(options?: ListChargesOptions): Promise<ReadonlyArray<Charge>> {
    return db.charges
      .filter((c) => inRange(c.settledAt ?? c.createdAt, options?.range))
      .filter((c) => !options?.customerId || c.customerId === options.customerId)
      .filter((c) => !options?.status || impliedChargeStatus(c, db.transactions) === options.status)
      .map((c) => ({ ...c, status: impliedChargeStatus(c, db.transactions) }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getCharge(id: ChargeId): Promise<Charge | null> {
    const charge = db.charges.find((c) => c.id === id);
    if (!charge) return null;
    return { ...charge, status: impliedChargeStatus(charge, db.transactions) };
  }

  async createCharge(params: CreateChargeParams): Promise<Charge> {
    if (!Number.isInteger(params.amountMinor) || params.amountMinor <= 0) {
      throw new Error("Charge amount must be a positive integer in minor units.");
    }
    const createdAt = params.createdAt ?? now();

    const order: Order = {
      id: asOrderId(nextId("ord")),
      customerId: params.customerId,
      description: params.description,
      lineItems: params.lineItems ?? [
        {
          sku: "—",
          name: params.description,
          quantity: 1,
          unitPriceMinor: params.amountMinor,
          currency: params.currency,
        },
      ],
      createdAt,
    };
    db.orders.push(order);

    const charge: Charge = {
      id: asChargeId(nextId("ch")),
      orderId: order.id,
      customerId: params.customerId,
      amount: { amountMinor: params.amountMinor, currency: params.currency },
      status: params.status ?? "succeeded",
      description: params.description,
      providerReference: params.providerReference?.trim() || `manual_${order.id}`,
      createdAt,
      settledAt: (params.status ?? "succeeded") === "succeeded" ? createdAt : null,
    };
    db.charges.push(charge);
    db.activity.push(
      logEntry("charge", charge.id, "merchant", "Store Team", null, charge.status, "Charge recorded"),
    );
    save();
    return charge;
  }

  async listOrders(): Promise<ReadonlyArray<Order>> {
    return [...db.orders];
  }

  async getOrder(id: OrderId): Promise<Order | null> {
    return db.orders.find((o) => o.id === id) ?? null;
  }

  // ── Refund requests ─────────────────────────────────────────────────────

  async listRefundRequests(
    options?: ListRefundRequestsOptions,
  ): Promise<ReadonlyArray<RefundRequest>> {
    return db.requests
      .filter((r) => inRange(r.createdAt, options?.range))
      .filter((r) => !options?.status || r.status === options.status)
      .filter((r) => !options?.customerId || r.customerId === options.customerId)
      .filter((r) => !options?.reason || r.reason === options.reason)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getRefundRequest(id: RefundRequestId): Promise<RefundRequest | null> {
    return db.requests.find((r) => r.id === id) ?? null;
  }

  async createRefundRequest(params: CreateRefundRequestParams): Promise<RefundRequest> {
    const charge = db.charges.find((c) => c.id === params.chargeId);
    if (!charge) throw new Error("That charge does not exist.");
    if (!Number.isInteger(params.requestedAmountMinor) || params.requestedAmountMinor <= 0) {
      throw new Error("Requested amount must be a positive integer in minor units.");
    }

    // The ceiling is derived from the ledger, not from anything stored on the
    // charge, so two open requests can never together exceed what was paid.
    const remaining = remainingRefundable(charge, db.transactions);
    if (params.requestedAmountMinor > remaining) {
      throw new Error(
        `Requested amount exceeds what is left refundable on this charge (${remaining} minor units).`,
      );
    }

    const request: RefundRequest = {
      id: asRefundRequestId(nextId("rr")),
      chargeId: params.chargeId,
      customerId: params.customerId,
      requestedAmount: {
        amountMinor: params.requestedAmountMinor,
        currency: params.currency,
      },
      approvedAmount: null,
      reason: params.reason,
      customerNote: params.customerNote,
      status: "requested",
      createdAt: now(),
      updatedAt: now(),
      linkedTicketId: params.linkedTicketId ?? null,
      procedure: withIds(params.procedure ?? DEFAULT_PROCEDURE),
      createdByMerchant: (params.actorType ?? "merchant") === "merchant",
    };
    db.requests.push(request);
    db.activity.push(
      logEntry(
        "refund_request",
        request.id,
        params.actorType ?? "merchant",
        params.actorName,
        null,
        "requested",
        params.customerNote || null,
      ),
    );
    save();
    return request;
  }

  async updateRefundRequest(params: UpdateRefundRequestParams): Promise<RefundRequest> {
    const index = db.requests.findIndex((r) => r.id === params.id);
    if (index === -1) throw new Error("That refund request does not exist.");
    const current = db.requests[index];

    const settled = db.transactions.some((t) => t.refundRequestId === current.id);
    const changes: string[] = [];

    let requestedAmount = current.requestedAmount;
    if (
      params.requestedAmountMinor !== undefined &&
      params.requestedAmountMinor !== current.requestedAmount.amountMinor
    ) {
      // The invariant, enforced rather than documented: once a transaction
      // exists the totals are sums over it, so the ask behind it is frozen.
      if (settled) {
        throw new Error(
          "This refund has already settled. Its amount cannot be edited — issue a new refund request instead.",
        );
      }
      if (!Number.isInteger(params.requestedAmountMinor) || params.requestedAmountMinor <= 0) {
        throw new Error("Requested amount must be a positive integer in minor units.");
      }
      const charge = db.charges.find((c) => c.id === current.chargeId);
      if (!charge) throw new Error("The charge behind this request is missing.");
      const remaining = remainingRefundable(charge, db.transactions);
      if (params.requestedAmountMinor > remaining) {
        throw new Error(
          `Amount exceeds what is left refundable on this charge (${remaining} minor units).`,
        );
      }
      requestedAmount = {
        amountMinor: params.requestedAmountMinor,
        currency: current.requestedAmount.currency,
      };
      changes.push(
        `amount ${current.requestedAmount.amountMinor} → ${params.requestedAmountMinor}`,
      );
    }

    if (params.reason && params.reason !== current.reason) {
      changes.push(`reason ${current.reason} → ${params.reason}`);
    }
    if (params.customerNote !== undefined && params.customerNote !== current.customerNote) {
      changes.push("note edited");
    }
    if (params.procedure) changes.push("procedure edited");
    if (params.linkedTicketId !== undefined && params.linkedTicketId !== current.linkedTicketId) {
      changes.push("conversation linked");
    }

    const updated: RefundRequest = {
      ...current,
      requestedAmount,
      reason: params.reason ?? current.reason,
      customerNote: params.customerNote ?? current.customerNote,
      procedure: params.procedure ?? current.procedure,
      linkedTicketId:
        params.linkedTicketId === undefined ? current.linkedTicketId : params.linkedTicketId,
      updatedAt: now(),
    };
    db.requests[index] = updated;

    if (changes.length > 0) {
      db.activity.push(
        logEntry(
          "refund_request",
          updated.id,
          "merchant",
          params.actorName,
          current.status,
          current.status,
          params.note ? `${changes.join(", ")} — ${params.note}` : changes.join(", "),
        ),
      );
    }
    save();
    return updated;
  }

  /**
   * The single mutation point for status. Everything that changes a refund's
   * state goes through here so the transition table and the audit trail cannot
   * be sidestepped.
   */
  #advance(
    id: RefundRequestId,
    to: RefundRequestStatus,
    actorType: ActorType,
    actorName: string,
    note: string | null,
    patch: Partial<RefundRequest> = {},
  ): RefundRequest {
    const index = db.requests.findIndex((r) => r.id === id);
    if (index === -1) throw new Error("That refund request does not exist.");
    const current = db.requests[index];
    assertLegalTransition(current.status, to);

    const updated: RefundRequest = { ...current, ...patch, status: to, updatedAt: now() };
    db.requests[index] = updated;
    db.activity.push(
      logEntry("refund_request", id, actorType, actorName, current.status, to, note),
    );
    return updated;
  }

  async setRefundStatus(params: SetRefundStatusParams): Promise<RefundRequest> {
    const current = db.requests.find((r) => r.id === params.id);
    if (!current) throw new Error("That refund request does not exist.");

    // Approving and declining are not status flips — they have their own
    // consequences — so they are routed to the methods that own them.
    if (params.to === "approved") {
      const amount = params.approveAmountMinor ?? current.requestedAmount.amountMinor;
      const result = await this.approveRefund({
        refundRequestId: params.id,
        amountMinor: amount,
        reason: params.reason ?? current.reason,
        note: params.note,
        actorName: params.actorName,
      });
      return result.request;
    }
    if (params.to === "declined") {
      return this.declineRefund({
        refundRequestId: params.id,
        reason: params.declineReason ?? "other",
        note: params.note,
        actorName: params.actorName,
      });
    }

    const updated = this.#advance(
      params.id,
      params.to,
      "merchant",
      params.actorName,
      params.note ?? null,
    );
    save();
    return updated;
  }

  // ── Refund transactions ─────────────────────────────────────────────────

  async listRefundTransactions(range?: DateRange): Promise<ReadonlyArray<RefundTransaction>> {
    return db.transactions
      .filter((t) => inRange(t.settledAt ?? t.createdAt, range))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getRefundTransaction(id: RefundTransactionId): Promise<RefundTransaction | null> {
    return db.transactions.find((t) => t.id === id) ?? null;
  }

  async createRefund(params: CreateRefundParams): Promise<RefundTransaction> {
    const charge = db.charges.find((c) => c.id === params.chargeId);
    if (!charge) throw new Error("That charge does not exist.");
    if (!Number.isInteger(params.amountMinor) || params.amountMinor <= 0) {
      throw new Error("Refund amount must be a positive integer in minor units.");
    }
    const remaining = remainingRefundable(charge, db.transactions);
    if (params.amountMinor > remaining) {
      throw new Error("Refund would exceed the remaining refundable amount on this charge.");
    }

    const transaction: RefundTransaction = {
      id: asRefundTransactionId(nextId("re")),
      refundRequestId: params.refundRequestId,
      chargeId: params.chargeId,
      amount: { amountMinor: params.amountMinor, currency: params.currency },
      providerReference: `re_local_${Date.now().toString(36)}`,
      createdAt: now(),
      settledAt: null,
    };
    db.transactions.push(transaction);
    save();
    return transaction;
  }

  // ── State machine actions ───────────────────────────────────────────────

  async approveRefund(params: ApproveRefundParams): Promise<ApproveRefundResult> {
    const current = db.requests.find((r) => r.id === params.refundRequestId);
    if (!current) throw new Error("That refund request does not exist.");
    if (current.status === "requested") {
      // Approving straight from `requested` still has to pass through review,
      // so the trail shows a review happened.
      this.#advance(current.id, "under_review", "merchant", params.actorName, "Picked up for review");
    }

    const transaction = await this.createRefund({
      refundRequestId: current.id,
      chargeId: current.chargeId,
      amountMinor: params.amountMinor,
      currency: current.requestedAmount.currency,
      reason: params.reason,
      note: params.note,
    });

    const partial = params.amountMinor < current.requestedAmount.amountMinor;
    const request = this.#advance(
      current.id,
      "approved",
      "merchant",
      params.actorName,
      params.note ?? (partial ? "Partial approval" : "Full refund approved"),
      {
        approvedAmount: {
          amountMinor: params.amountMinor,
          currency: current.requestedAmount.currency,
        },
      },
    );
    save();
    return { request, transaction };
  }

  async declineRefund(params: DeclineRefundParams): Promise<RefundRequest> {
    const current = db.requests.find((r) => r.id === params.refundRequestId);
    if (!current) throw new Error("That refund request does not exist.");
    if (current.status === "requested") {
      this.#advance(current.id, "under_review", "merchant", params.actorName, "Picked up for review");
    }
    const updated = this.#advance(
      current.id,
      "declined",
      "merchant",
      params.actorName,
      params.note ? `${params.reason} — ${params.note}` : params.reason,
    );
    save();
    return updated;
  }

  async retryRefund(refundRequestId: RefundRequestId, actorName: string): Promise<RefundRequest> {
    const updated = this.#advance(
      refundRequestId,
      "processing",
      "merchant",
      actorName,
      "Retried after failure",
    );
    save();
    return updated;
  }

  async settleRefund(
    refundRequestId: RefundRequestId,
    outcome: "succeeded" | "failed",
  ): Promise<RefundRequest> {
    const current = db.requests.find((r) => r.id === refundRequestId);
    if (!current) throw new Error("That refund request does not exist.");
    if (current.status === "approved") {
      this.#advance(current.id, "processing", "provider", "Payment System", "Sent to provider");
    }

    // A settled refund has, by definition, been through its procedure. Leaving
    // steps open would show the customer "0 of 5 done" on a finished refund.
    const finished = db.requests.find((r) => r.id === refundRequestId);
    const procedure =
      outcome === "succeeded" && finished
        ? finished.procedure.map((step) =>
            step.status === "done" ? step : { ...step, status: "done" as const, completedAt: now() },
          )
        : undefined;

    const updated = this.#advance(
      refundRequestId,
      outcome,
      "provider",
      "Payment Provider",
      outcome === "succeeded" ? "Settled to original payment method" : "Provider rejected the refund",
      procedure ? { procedure } : {},
    );

    // Only a settled transaction counts toward the derived totals.
    const txIndex = db.transactions.findIndex((t) => t.refundRequestId === refundRequestId);
    if (txIndex !== -1) {
      db.transactions[txIndex] = {
        ...db.transactions[txIndex],
        settledAt: outcome === "succeeded" ? now() : null,
      };
    }
    save();
    return updated;
  }

  // ── Derived summary ─────────────────────────────────────────────────────

  async getBalanceSummary(range?: DateRange): Promise<BalanceSummary> {
    const merchant = await this.getMerchant();
    return deriveBalanceSummary({
      charges: db.charges,
      transactions: db.transactions,
      requests: db.requests,
      currency: merchant.currency as CurrencyCode,
      range,
    });
  }

  // ── Activity log ────────────────────────────────────────────────────────

  async listActivityLog(options?: {
    entityType?: ActivityLogEntry["entityType"];
    entityId?: string;
    actorType?: ActorType;
  }): Promise<ReadonlyArray<ActivityLogEntry>> {
    return db.activity
      .filter((e) => !options?.entityType || e.entityType === options.entityType)
      .filter((e) => !options?.entityId || e.entityId === options.entityId)
      .filter((e) => !options?.actorType || e.actor.type === options.actorType)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  // ── Support conversations ───────────────────────────────────────────────

  async listSupportTickets(options?: { customerId?: CustomerId }): Promise<
    ReadonlyArray<SupportTicket>
  > {
    return db.tickets
      .filter((t) => !options?.customerId || t.customerId === options.customerId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getSupportTicket(id: SupportTicketId): Promise<SupportTicket | null> {
    return db.tickets.find((t) => t.id === id) ?? null;
  }

  async createSupportTicket(params: CreateTicketParams): Promise<SupportTicket> {
    const stamp = now();
    const message: TicketMessage = {
      id: nextId("msg"),
      ticketId: asSupportTicketId("pending"),
      authorType: params.authorType,
      authorName: params.authorName,
      body: params.body.trim(),
      createdAt: stamp,
    };
    const ticket: SupportTicket = {
      id: asSupportTicketId(nextId("tkt")),
      refundRequestId: params.refundRequestId ?? null,
      customerId: params.customerId,
      subject: params.subject.trim(),
      status: params.authorType === "customer" ? "open" : "pending_customer",
      priority: params.priority ?? "normal",
      messages: [{ ...message, ticketId: asSupportTicketId(`tkt_pending`) }],
      createdAt: stamp,
      updatedAt: stamp,
      // The side that opened the thread has by definition read it.
      merchantLastReadAt: params.authorType === "merchant" ? stamp : null,
      customerLastReadAt: params.authorType === "customer" ? stamp : null,
    };
    // Stamp the real ticket id onto the opening message now that it exists.
    const withId: SupportTicket = {
      ...ticket,
      messages: ticket.messages.map((m) => ({ ...m, ticketId: ticket.id })),
    };
    db.tickets.push(withId);
    db.activity.push(
      logEntry("ticket", withId.id, params.authorType, params.authorName, null, withId.status, withId.subject),
    );
    save();
    return withId;
  }

  async addTicketMessage(
    ticketId: SupportTicketId,
    body: string,
    actorName: string,
    authorType: ActorType = "merchant",
  ): Promise<SupportTicket> {
    const index = db.tickets.findIndex((t) => t.id === ticketId);
    if (index === -1) throw new Error("That conversation does not exist.");
    const current = db.tickets[index];
    const stamp = now();

    const message: TicketMessage = {
      id: nextId("msg"),
      ticketId,
      authorType,
      authorName: actorName,
      body: body.trim(),
      createdAt: stamp,
    };

    // Answering hands the ball to the other side.
    const status: TicketStatus =
      current.status === "resolved" || current.status === "closed"
        ? current.status
        : authorType === "merchant"
          ? "pending_customer"
          : "pending_merchant";

    const updated: SupportTicket = {
      ...current,
      messages: [...current.messages, message],
      status,
      updatedAt: stamp,
      merchantLastReadAt: authorType === "merchant" ? stamp : current.merchantLastReadAt,
      customerLastReadAt: authorType === "customer" ? stamp : current.customerLastReadAt,
    };
    db.tickets[index] = updated;
    save();
    return updated;
  }

  async setTicketStatus(
    id: SupportTicketId,
    status: TicketStatus,
    actorName: string,
  ): Promise<SupportTicket> {
    const index = db.tickets.findIndex((t) => t.id === id);
    if (index === -1) throw new Error("That conversation does not exist.");
    const current = db.tickets[index];
    const updated: SupportTicket = { ...current, status, updatedAt: now() };
    db.tickets[index] = updated;
    db.activity.push(
      logEntry("ticket", id, "merchant", actorName, current.status, status, null),
    );
    save();
    return updated;
  }

  async markTicketRead(id: SupportTicketId, side: "merchant" | "customer"): Promise<SupportTicket> {
    const index = db.tickets.findIndex((t) => t.id === id);
    if (index === -1) throw new Error("That conversation does not exist.");
    const current = db.tickets[index];
    const stamp = now();
    const updated: SupportTicket = {
      ...current,
      merchantLastReadAt: side === "merchant" ? stamp : current.merchantLastReadAt,
      customerLastReadAt: side === "customer" ? stamp : current.customerLastReadAt,
    };
    db.tickets[index] = updated;
    save();
    return updated;
  }

  // ── Settings ────────────────────────────────────────────────────────────

  async getSettings(): Promise<Settings> {
    if (!db.settings) {
      db.settings = DEFAULT_SETTINGS;
      save();
    }
    return db.settings;
  }

  async saveSettings(next: Settings, actorName: string): Promise<Settings> {
    db.settings = next;
    db.activity.push(
      logEntry("settings", db.merchant?.id ?? "merchant", "merchant", actorName, null, "updated", "Settings updated"),
    );
    save();
    return next;
  }
}

function stripSecrets(user: StoredUser): AppUser {
  const { passwordHash: _hash, salt: _salt, ...rest } = user;
  void _hash;
  void _salt;
  return rest;
}

/** Wipes local storage back to empty. Exposed for the console's Settings page. */
export function resetLocalData(): void {
  db = emptyDb();
  save();
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Nothing to do — the in-memory copy is already empty.
  }
}

export const localProvider: PaymentProvider = new LocalProvider();
