import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
  EmailConfirmationRequired,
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
  type SetRefundStatusParams,
  type SignInParams,
  type SignUpParams,
  type SupportTicket,
  type SupportTicketId,
  type TicketMessage,
  type TicketStatus,
  type UpdateRefundRequestParams,
} from "./types";
import { deriveBalanceSummary, impliedChargeStatus, inRange, remainingRefundable } from "../derive";
import { SettingsSchema, type Settings } from "../schema";

/**
 * The Supabase adapter.
 *
 * Same contract as `local.ts`, backed by Postgres. The invariants are enforced
 * twice over on purpose: this module refuses the same things the local adapter
 * does, and `supabase/schema.sql` installs triggers that refuse them again at
 * the database, where no client can talk its way past them. If the two ever
 * disagree the database wins, which is the right way round.
 *
 * Row-level security does the access control. The anon key in the browser is
 * public by design — what a session can read is decided by `is_merchant()` and
 * `my_customer_id()` in Postgres, not by anything here.
 */

const DEFAULT_SETTINGS: Settings = {
  autoApproveThresholdMinor: 0,
  refundWindowDays: 30,
  requiredReasonCodes: ["fraudulent", "duplicate"],
  notifyOnNewRequest: true,
  notifyOnStatusChange: true,
  notifyOnHighValue: true,
  highValueThresholdMinor: 50000,
};

// ── Row shapes, as they come back from Postgres ─────────────────────────────

interface CustomerRow { id: string; name: string; email: string; created_at: string }
interface OrderRow { id: string; customer_id: string; description: string; line_items: Order["lineItems"]; created_at: string }
interface ChargeRow {
  id: string; order_id: string; customer_id: string; amount_minor: number | string;
  currency: CurrencyCode; status: Charge["status"]; description: string;
  provider_reference: string; created_at: string; settled_at: string | null;
}
interface StepRow {
  id: string; refund_request_id: string; position: number; title: string; detail: string;
  owner: ProcedureStep["owner"]; status: ProcedureStep["status"]; completed_at: string | null;
}
interface RequestRow {
  id: string; charge_id: string; customer_id: string;
  requested_amount_minor: number | string; approved_amount_minor: number | string | null;
  currency: CurrencyCode; reason: RefundRequest["reason"]; customer_note: string;
  status: RefundRequestStatus; linked_ticket_id: string | null;
  created_by_merchant: boolean; created_at: string; updated_at: string;
  procedure_steps?: StepRow[];
}
interface TransactionRow {
  id: string; refund_request_id: string; charge_id: string; amount_minor: number | string;
  currency: CurrencyCode; provider_reference: string; created_at: string; settled_at: string | null;
}
interface ActivityRow {
  id: string; entity_type: ActivityLogEntry["entityType"]; entity_id: string;
  actor_type: ActorType; actor_name: string; from_status: string | null;
  to_status: string; note: string | null; created_at: string;
}
interface MessageRow {
  id: string; ticket_id: string; author_type: ActorType; author_name: string;
  body: string; created_at: string;
}
interface TicketRow {
  id: string; customer_id: string; refund_request_id: string | null; subject: string;
  status: TicketStatus; priority: SupportTicket["priority"];
  merchant_last_read_at: string | null; customer_last_read_at: string | null;
  created_at: string; updated_at: string; ticket_messages?: MessageRow[];
}

/**
 * `bigint` arrives as a string from postgres-js, because 64 bits do not always
 * fit a JS number. Every amount in this app is well inside the safe range, but
 * the string would silently poison arithmetic — `"100" + 1` is `"1001"`.
 */
function minor(value: number | string): number {
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isSafeInteger(n)) throw new Error(`Amount out of safe integer range: ${value}`);
  return n;
}

/**
 * Turns GoTrue's wire messages into something a customer can act on.
 *
 * The rate-limit one matters most: on Supabase's built-in mailer a signup can
 * fail purely because too many confirmation emails went out this hour, and
 * "email rate limit exceeded" reads like the customer did something wrong.
 * Anything unrecognised is passed through untouched rather than replaced with
 * a vague catch-all.
 */
function humanise(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("rate limit")) {
    return "We could not send the confirmation email just now — too many have gone out in the last hour. Please try again shortly.";
  }
  if (lower.includes("already registered") || lower.includes("already been registered")) {
    return "An account with that email already exists. Try signing in instead.";
  }
  if (lower.includes("invalid login credentials")) {
    return "That email and password do not match an account.";
  }
  if (lower.includes("email not confirmed")) {
    return "This account still needs confirming — open the link we emailed you, then sign in.";
  }
  if (lower.includes("is invalid")) {
    return "That email address was not accepted. Please check it and try again.";
  }
  return message;
}

const isoOrNull = (v: string | null): string | null => (v === null ? null : new Date(v).toISOString());
const iso = (v: string): string => new Date(v).toISOString();

// ── Row → domain ────────────────────────────────────────────────────────────

const toCustomer = (r: CustomerRow): Customer => ({
  id: asCustomerId(r.id), name: r.name, email: r.email, createdAt: iso(r.created_at),
});

const toOrder = (r: OrderRow): Order => ({
  id: asOrderId(r.id), customerId: asCustomerId(r.customer_id), description: r.description,
  lineItems: r.line_items ?? [], createdAt: iso(r.created_at),
});

const toCharge = (r: ChargeRow): Charge => ({
  id: asChargeId(r.id), orderId: asOrderId(r.order_id), customerId: asCustomerId(r.customer_id),
  amount: { amountMinor: minor(r.amount_minor), currency: r.currency },
  status: r.status, description: r.description, providerReference: r.provider_reference,
  createdAt: iso(r.created_at), settledAt: isoOrNull(r.settled_at),
});

const toStep = (r: StepRow): ProcedureStep => ({
  id: r.id, title: r.title, detail: r.detail, owner: r.owner,
  status: r.status, completedAt: isoOrNull(r.completed_at),
});

const toRequest = (r: RequestRow): RefundRequest => ({
  id: asRefundRequestId(r.id), chargeId: asChargeId(r.charge_id), customerId: asCustomerId(r.customer_id),
  requestedAmount: { amountMinor: minor(r.requested_amount_minor), currency: r.currency },
  approvedAmount:
    r.approved_amount_minor === null
      ? null
      : { amountMinor: minor(r.approved_amount_minor), currency: r.currency },
  reason: r.reason, customerNote: r.customer_note, status: r.status,
  createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
  linkedTicketId: r.linked_ticket_id ? asSupportTicketId(r.linked_ticket_id) : null,
  procedure: [...(r.procedure_steps ?? [])].sort((a, b) => a.position - b.position).map(toStep),
  createdByMerchant: r.created_by_merchant,
});

const toTransaction = (r: TransactionRow): RefundTransaction => ({
  id: asRefundTransactionId(r.id), refundRequestId: asRefundRequestId(r.refund_request_id),
  chargeId: asChargeId(r.charge_id),
  amount: { amountMinor: minor(r.amount_minor), currency: r.currency },
  providerReference: r.provider_reference, createdAt: iso(r.created_at),
  settledAt: isoOrNull(r.settled_at),
});

const toActivity = (r: ActivityRow): ActivityLogEntry => ({
  id: asActivityLogEntryId(r.id), entityType: r.entity_type, entityId: r.entity_id,
  actor: { type: r.actor_type, name: r.actor_name },
  fromStatus: r.from_status, toStatus: r.to_status, note: r.note, createdAt: iso(r.created_at),
});

const toMessage = (r: MessageRow): TicketMessage => ({
  id: r.id, ticketId: asSupportTicketId(r.ticket_id), authorType: r.author_type,
  authorName: r.author_name, body: r.body, createdAt: iso(r.created_at),
});

const toTicket = (r: TicketRow): SupportTicket => ({
  id: asSupportTicketId(r.id),
  refundRequestId: r.refund_request_id ? asRefundRequestId(r.refund_request_id) : null,
  customerId: asCustomerId(r.customer_id), subject: r.subject, status: r.status,
  priority: r.priority,
  messages: [...(r.ticket_messages ?? [])]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(toMessage),
  createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
  merchantLastReadAt: isoOrNull(r.merchant_last_read_at),
  customerLastReadAt: isoOrNull(r.customer_last_read_at),
});

const REQUEST_SELECT = "*, procedure_steps(*)";
const TICKET_SELECT = "*, ticket_messages(*)";

class SupabaseProvider implements PaymentProvider {
  readonly #db: SupabaseClient;
  /** Cached so every write does not re-fetch the actor's display name. */
  #profile: AppUser | null = null;

  constructor(url: string, key: string) {
    this.#db = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }

  /** Unwraps a PostgREST result, turning its error into a thrown Error. */
  #unwrap<T>(result: { data: T | null; error: { message: string } | null }): NonNullable<T> {
    if (result.error) throw new Error(result.error.message);
    if (result.data === null || result.data === undefined) throw new Error("No data returned.");
    return result.data as NonNullable<T>;
  }

  async #actor(): Promise<AppUser> {
    const user = await this.getCurrentUser();
    if (!user) throw new Error("You are signed out. Sign in again to continue.");
    return user;
  }

  /**
   * Appends to the audit trail. Failures here are logged, never thrown: losing
   * a trail entry is bad, but rolling back a settled refund because its
   * bookkeeping row failed would be worse.
   */
  async #log(
    entityType: ActivityLogEntry["entityType"],
    entityId: string,
    actorType: ActorType,
    actorName: string,
    fromStatus: string | null,
    toStatus: string,
    note: string | null,
  ): Promise<void> {
    const { error } = await this.#db.from("activity_log").insert({
      entity_type: entityType, entity_id: entityId, actor_type: actorType,
      actor_name: actorName, from_status: fromStatus, to_status: toStatus, note,
    });
    if (error) console.warn("activity_log append failed:", error.message);
  }

  // ── Accounts ────────────────────────────────────────────────────────────

  async signUp({ email, password, name }: SignUpParams): Promise<AppUser> {
    if (password.length < 8) throw new AuthError("Password must be at least 8 characters.");
    const { data, error } = await this.#db.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { name: name.trim() } },
    });
    if (error) throw new AuthError(humanise(error.message));
    if (!data.user) throw new AuthError("That account could not be created.");
    this.#profile = null;
    const user = await this.getCurrentUser();
    if (!user) {
      // Email confirmation is on: the account exists, it just has no session
      // until the address is confirmed. The caller shows a waiting state.
      throw new EmailConfirmationRequired(email.trim().toLowerCase());
    }
    return user;
  }

  async signIn({ email, password }: SignInParams): Promise<AppUser> {
    const { error } = await this.#db.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw new AuthError(humanise(error.message));
    this.#profile = null;
    const user = await this.getCurrentUser();
    if (!user) throw new AuthError("Signed in, but no profile was found for that account.");
    return user;
  }

  async signOut(): Promise<void> {
    this.#profile = null;
    await this.#db.auth.signOut();
  }

  async getCurrentUser(): Promise<AppUser | null> {
    if (this.#profile) return this.#profile;
    const { data } = await this.#db.auth.getUser();
    if (!data.user) return null;

    const { data: profile, error } = await this.#db
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .maybeSingle();
    if (error || !profile) return null;

    this.#profile = {
      id: asUserId(profile.id),
      email: profile.email,
      name: profile.name,
      role: profile.role,
      customerId: profile.customer_id ? asCustomerId(profile.customer_id) : null,
      createdAt: iso(profile.created_at),
    };
    return this.#profile;
  }

  // ── Merchant ────────────────────────────────────────────────────────────

  async getMerchant(): Promise<Merchant> {
    const { data } = await this.#db.from("merchants").select("*").limit(1).maybeSingle();
    if (data) {
      return {
        id: asMerchantId(data.id), name: data.name, email: data.email,
        currency: data.currency, createdAt: iso(data.created_at),
      };
    }
    const created = this.#unwrap(
      await this.#db.from("merchants").insert({ name: "Your store" }).select().single(),
    ) as { id: string; name: string; email: string; currency: CurrencyCode; created_at: string };
    return {
      id: asMerchantId(created.id), name: created.name, email: created.email,
      currency: created.currency, createdAt: iso(created.created_at),
    };
  }

  // ── Customers ───────────────────────────────────────────────────────────

  async listCustomers(): Promise<ReadonlyArray<Customer>> {
    const rows = this.#unwrap(
      await this.#db.from("customers").select("*").order("created_at", { ascending: false }),
    ) as CustomerRow[];
    return rows.map(toCustomer);
  }

  async getCustomer(id: CustomerId): Promise<Customer | null> {
    const { data } = await this.#db.from("customers").select("*").eq("id", id).maybeSingle();
    return data ? toCustomer(data as CustomerRow) : null;
  }

  async createCustomer({ name, email }: CreateCustomerParams): Promise<Customer> {
    const normalised = email.trim().toLowerCase();
    const { data: existing } = await this.#db
      .from("customers").select("*").eq("email", normalised).maybeSingle();
    if (existing) return toCustomer(existing as CustomerRow);

    const row = this.#unwrap(
      await this.#db.from("customers").insert({ name: name.trim(), email: normalised }).select().single(),
    ) as CustomerRow;
    return toCustomer(row);
  }

  // ── Charges & orders ────────────────────────────────────────────────────

  async #transactionsFor(chargeIds?: string[]): Promise<RefundTransaction[]> {
    let query = this.#db.from("refund_transactions").select("*");
    if (chargeIds && chargeIds.length > 0) query = query.in("charge_id", chargeIds);
    const rows = this.#unwrap(await query) as TransactionRow[];
    return rows.map(toTransaction);
  }

  async listCharges(options?: ListChargesOptions): Promise<ReadonlyArray<Charge>> {
    let query = this.#db.from("charges").select("*").order("created_at", { ascending: false });
    if (options?.customerId) query = query.eq("customer_id", options.customerId);
    const rows = this.#unwrap(await query) as ChargeRow[];

    const charges = rows.map(toCharge);
    const transactions = await this.#transactionsFor(charges.map((c) => c.id));

    // Status is derived from the ledger on read, exactly as it is locally, so
    // a stale `status` column can never be what a screen believes.
    return charges
      .map((c) => ({ ...c, status: impliedChargeStatus(c, transactions) }))
      .filter((c) => inRange(c.settledAt ?? c.createdAt, options?.range))
      .filter((c) => !options?.status || c.status === options.status);
  }

  async getCharge(id: ChargeId): Promise<Charge | null> {
    const { data } = await this.#db.from("charges").select("*").eq("id", id).maybeSingle();
    if (!data) return null;
    const charge = toCharge(data as ChargeRow);
    const transactions = await this.#transactionsFor([charge.id]);
    return { ...charge, status: impliedChargeStatus(charge, transactions) };
  }

  async createCharge(params: CreateChargeParams): Promise<Charge> {
    if (!Number.isInteger(params.amountMinor) || params.amountMinor <= 0) {
      throw new Error("Charge amount must be a positive integer in minor units.");
    }
    const actor = await this.#actor();
    const createdAt = params.createdAt ?? new Date().toISOString();
    const status = params.status ?? "succeeded";

    const order = this.#unwrap(
      await this.#db.from("orders").insert({
        customer_id: params.customerId,
        description: params.description,
        line_items: params.lineItems ?? [
          {
            sku: "—", name: params.description, quantity: 1,
            unitPriceMinor: params.amountMinor, currency: params.currency,
          },
        ],
        created_at: createdAt,
      }).select().single(),
    ) as OrderRow;

    const row = this.#unwrap(
      await this.#db.from("charges").insert({
        order_id: order.id,
        customer_id: params.customerId,
        amount_minor: params.amountMinor,
        currency: params.currency,
        status,
        description: params.description,
        provider_reference: params.providerReference?.trim() || `manual_${order.id.slice(0, 8)}`,
        created_at: createdAt,
        settled_at: status === "succeeded" ? createdAt : null,
      }).select().single(),
    ) as ChargeRow;

    const charge = toCharge(row);
    await this.#log("charge", charge.id, "merchant", actor.name, null, charge.status, "Charge recorded");
    return charge;
  }

  async listOrders(): Promise<ReadonlyArray<Order>> {
    const rows = this.#unwrap(await this.#db.from("orders").select("*")) as OrderRow[];
    return rows.map(toOrder);
  }

  async getOrder(id: OrderId): Promise<Order | null> {
    const { data } = await this.#db.from("orders").select("*").eq("id", id).maybeSingle();
    return data ? toOrder(data as OrderRow) : null;
  }

  // ── Refund requests ─────────────────────────────────────────────────────

  async listRefundRequests(
    options?: ListRefundRequestsOptions,
  ): Promise<ReadonlyArray<RefundRequest>> {
    let query = this.#db
      .from("refund_requests")
      .select(REQUEST_SELECT)
      .order("created_at", { ascending: false });
    if (options?.status) query = query.eq("status", options.status);
    if (options?.customerId) query = query.eq("customer_id", options.customerId);
    if (options?.reason) query = query.eq("reason", options.reason);

    const rows = this.#unwrap(await query) as RequestRow[];
    return rows.map(toRequest).filter((r) => inRange(r.createdAt, options?.range));
  }

  async getRefundRequest(id: RefundRequestId): Promise<RefundRequest | null> {
    const { data } = await this.#db
      .from("refund_requests").select(REQUEST_SELECT).eq("id", id).maybeSingle();
    return data ? toRequest(data as RequestRow) : null;
  }

  async #insertSteps(
    requestId: string,
    steps: ReadonlyArray<Omit<ProcedureStep, "id">>,
  ): Promise<void> {
    if (steps.length === 0) return;
    const { error } = await this.#db.from("procedure_steps").insert(
      steps.map((s, position) => ({
        refund_request_id: requestId, position,
        title: s.title, detail: s.detail, owner: s.owner,
        status: s.status, completed_at: s.completedAt,
      })),
    );
    if (error) throw new Error(error.message);
  }

  async createRefundRequest(params: CreateRefundRequestParams): Promise<RefundRequest> {
    if (!Number.isInteger(params.requestedAmountMinor) || params.requestedAmountMinor <= 0) {
      throw new Error("Requested amount must be a positive integer in minor units.");
    }
    const charge = await this.getCharge(params.chargeId);
    if (!charge) throw new Error("That charge does not exist.");

    const transactions = await this.#transactionsFor([charge.id]);
    const remaining = remainingRefundable(charge, transactions);
    if (params.requestedAmountMinor > remaining) {
      throw new Error(
        `Requested amount exceeds what is left refundable on this charge (${remaining} minor units).`,
      );
    }

    const row = this.#unwrap(
      await this.#db.from("refund_requests").insert({
        charge_id: params.chargeId,
        customer_id: params.customerId,
        requested_amount_minor: params.requestedAmountMinor,
        currency: params.currency,
        reason: params.reason,
        customer_note: params.customerNote,
        linked_ticket_id: params.linkedTicketId ?? null,
        created_by_merchant: (params.actorType ?? "merchant") === "merchant",
      }).select().single(),
    ) as RequestRow;

    await this.#insertSteps(row.id, params.procedure ?? DEFAULT_PROCEDURE);
    await this.#log(
      "refund_request", row.id, params.actorType ?? "merchant", params.actorName,
      null, "requested", params.customerNote || null,
    );

    const created = await this.getRefundRequest(asRefundRequestId(row.id));
    if (!created) throw new Error("The request was created but could not be read back.");
    return created;
  }

  async updateRefundRequest(params: UpdateRefundRequestParams): Promise<RefundRequest> {
    const current = await this.getRefundRequest(params.id);
    if (!current) throw new Error("That refund request does not exist.");

    const transactions = this.#unwrap(
      await this.#db.from("refund_transactions").select("*").eq("refund_request_id", params.id),
    ) as TransactionRow[];
    const settled = transactions.length > 0;
    const changes: string[] = [];

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (
      params.requestedAmountMinor !== undefined &&
      params.requestedAmountMinor !== current.requestedAmount.amountMinor
    ) {
      // The database refuses this too — see `refund_requests_freeze_settled`.
      // Checking here as well turns a Postgres error into a sentence a
      // reviewer can act on.
      if (settled) {
        throw new Error(
          "This refund has already settled. Its amount cannot be edited — issue a new refund request instead.",
        );
      }
      if (!Number.isInteger(params.requestedAmountMinor) || params.requestedAmountMinor <= 0) {
        throw new Error("Requested amount must be a positive integer in minor units.");
      }
      const charge = await this.getCharge(current.chargeId);
      if (!charge) throw new Error("The charge behind this request is missing.");
      const remaining = remainingRefundable(charge, await this.#transactionsFor([charge.id]));
      if (params.requestedAmountMinor > remaining) {
        throw new Error(
          `Amount exceeds what is left refundable on this charge (${remaining} minor units).`,
        );
      }
      patch.requested_amount_minor = params.requestedAmountMinor;
      changes.push(`amount ${current.requestedAmount.amountMinor} → ${params.requestedAmountMinor}`);
    }

    if (params.reason && params.reason !== current.reason) {
      patch.reason = params.reason;
      changes.push(`reason ${current.reason} → ${params.reason}`);
    }
    if (params.customerNote !== undefined && params.customerNote !== current.customerNote) {
      patch.customer_note = params.customerNote;
      changes.push("note edited");
    }
    if (params.linkedTicketId !== undefined && params.linkedTicketId !== current.linkedTicketId) {
      patch.linked_ticket_id = params.linkedTicketId;
      changes.push("conversation linked");
    }

    const { error } = await this.#db.from("refund_requests").update(patch).eq("id", params.id);
    if (error) throw new Error(error.message);

    if (params.procedure) {
      // Steps are replaced wholesale: the editor reorders and removes them, and
      // position is unique per request, so a diff would deadlock on itself.
      await this.#db.from("procedure_steps").delete().eq("refund_request_id", params.id);
      await this.#insertSteps(params.id, params.procedure);
      changes.push("procedure edited");
    }

    if (changes.length > 0) {
      await this.#log(
        "refund_request", params.id, "merchant", params.actorName,
        current.status, current.status,
        params.note ? `${changes.join(", ")} — ${params.note}` : changes.join(", "),
      );
    }

    const updated = await this.getRefundRequest(params.id);
    if (!updated) throw new Error("The request could not be read back.");
    return updated;
  }

  /** The single mutation point for status, mirroring the local adapter. */
  async #advance(
    id: RefundRequestId,
    to: RefundRequestStatus,
    actorType: ActorType,
    actorName: string,
    note: string | null,
    patch: Record<string, unknown> = {},
  ): Promise<RefundRequest> {
    const current = await this.getRefundRequest(id);
    if (!current) throw new Error("That refund request does not exist.");
    assertLegalTransition(current.status, to);

    const { error } = await this.#db
      .from("refund_requests")
      .update({ ...patch, status: to, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw new Error(error.message);

    await this.#log("refund_request", id, actorType, actorName, current.status, to, note);
    const updated = await this.getRefundRequest(id);
    if (!updated) throw new Error("The request could not be read back.");
    return updated;
  }

  async setRefundStatus(params: SetRefundStatusParams): Promise<RefundRequest> {
    const current = await this.getRefundRequest(params.id);
    if (!current) throw new Error("That refund request does not exist.");

    if (params.to === "approved") {
      const result = await this.approveRefund({
        refundRequestId: params.id,
        amountMinor: params.approveAmountMinor ?? current.requestedAmount.amountMinor,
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
    return this.#advance(params.id, params.to, "merchant", params.actorName, params.note ?? null);
  }

  // ── Refund transactions ─────────────────────────────────────────────────

  async listRefundTransactions(range?: DateRange): Promise<ReadonlyArray<RefundTransaction>> {
    const rows = this.#unwrap(
      await this.#db.from("refund_transactions").select("*").order("created_at", { ascending: false }),
    ) as TransactionRow[];
    return rows.map(toTransaction).filter((t) => inRange(t.settledAt ?? t.createdAt, range));
  }

  async getRefundTransaction(id: RefundTransactionId): Promise<RefundTransaction | null> {
    const { data } = await this.#db
      .from("refund_transactions").select("*").eq("id", id).maybeSingle();
    return data ? toTransaction(data as TransactionRow) : null;
  }

  async createRefund(params: CreateRefundParams): Promise<RefundTransaction> {
    if (!Number.isInteger(params.amountMinor) || params.amountMinor <= 0) {
      throw new Error("Refund amount must be a positive integer in minor units.");
    }
    const charge = await this.getCharge(params.chargeId);
    if (!charge) throw new Error("That charge does not exist.");
    const remaining = remainingRefundable(charge, await this.#transactionsFor([charge.id]));
    if (params.amountMinor > remaining) {
      throw new Error("Refund would exceed the remaining refundable amount on this charge.");
    }

    const row = this.#unwrap(
      await this.#db.from("refund_transactions").insert({
        refund_request_id: params.refundRequestId,
        charge_id: params.chargeId,
        amount_minor: params.amountMinor,
        currency: params.currency,
        provider_reference: `re_${Date.now().toString(36)}`,
      }).select().single(),
    ) as TransactionRow;
    return toTransaction(row);
  }

  // ── State machine actions ───────────────────────────────────────────────

  async approveRefund(params: ApproveRefundParams): Promise<ApproveRefundResult> {
    const current = await this.getRefundRequest(params.refundRequestId);
    if (!current) throw new Error("That refund request does not exist.");
    if (current.status === "requested") {
      await this.#advance(current.id, "under_review", "merchant", params.actorName, "Picked up for review");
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
    const request = await this.#advance(
      current.id, "approved", "merchant", params.actorName,
      params.note ?? (partial ? "Partial approval" : "Full refund approved"),
      { approved_amount_minor: params.amountMinor },
    );
    return { request, transaction };
  }

  async declineRefund(params: DeclineRefundParams): Promise<RefundRequest> {
    const current = await this.getRefundRequest(params.refundRequestId);
    if (!current) throw new Error("That refund request does not exist.");
    if (current.status === "requested") {
      await this.#advance(current.id, "under_review", "merchant", params.actorName, "Picked up for review");
    }
    return this.#advance(
      current.id, "declined", "merchant", params.actorName,
      params.note ? `${params.reason} — ${params.note}` : params.reason,
    );
  }

  async retryRefund(refundRequestId: RefundRequestId, actorName: string): Promise<RefundRequest> {
    return this.#advance(refundRequestId, "processing", "merchant", actorName, "Retried after failure");
  }

  async settleRefund(
    refundRequestId: RefundRequestId,
    outcome: "succeeded" | "failed",
  ): Promise<RefundRequest> {
    const current = await this.getRefundRequest(refundRequestId);
    if (!current) throw new Error("That refund request does not exist.");
    if (current.status === "approved") {
      await this.#advance(current.id, "processing", "provider", "Payment System", "Sent to provider");
    }

    const updated = await this.#advance(
      refundRequestId, outcome, "provider", "Payment Provider",
      outcome === "succeeded" ? "Settled to original payment method" : "Provider rejected the refund",
    );

    if (outcome === "succeeded") {
      // Only a settled transaction counts toward the derived totals.
      await this.#db
        .from("refund_transactions")
        .update({ settled_at: new Date().toISOString() })
        .eq("refund_request_id", refundRequestId);

      // A settled refund has been through its procedure by definition.
      await this.#db
        .from("procedure_steps")
        .update({ status: "done", completed_at: new Date().toISOString() })
        .eq("refund_request_id", refundRequestId)
        .neq("status", "done");

      const done = await this.getRefundRequest(refundRequestId);
      if (done) return done;
    }
    return updated;
  }

  // ── Derived summary ─────────────────────────────────────────────────────

  async getBalanceSummary(range?: DateRange): Promise<BalanceSummary> {
    const [merchant, charges, transactions, requests] = await Promise.all([
      this.getMerchant(),
      this.listCharges(),
      this.listRefundTransactions(),
      this.listRefundRequests(),
    ]);
    // Summed by the same derivation layer the local adapter uses, so the two
    // backends cannot produce different totals from the same records.
    return deriveBalanceSummary({
      charges: [...charges], transactions: [...transactions], requests: [...requests],
      currency: merchant.currency, range,
    });
  }

  // ── Activity log ────────────────────────────────────────────────────────

  async listActivityLog(options?: {
    entityType?: ActivityLogEntry["entityType"];
    entityId?: string;
    actorType?: ActorType;
  }): Promise<ReadonlyArray<ActivityLogEntry>> {
    let query = this.#db.from("activity_log").select("*").order("created_at", { ascending: false });
    if (options?.entityType) query = query.eq("entity_type", options.entityType);
    if (options?.entityId) query = query.eq("entity_id", options.entityId);
    if (options?.actorType) query = query.eq("actor_type", options.actorType);
    const rows = this.#unwrap(await query) as ActivityRow[];
    return rows.map(toActivity);
  }

  // ── Support conversations ───────────────────────────────────────────────

  async listSupportTickets(options?: { customerId?: CustomerId }): Promise<
    ReadonlyArray<SupportTicket>
  > {
    let query = this.#db
      .from("support_tickets").select(TICKET_SELECT).order("updated_at", { ascending: false });
    if (options?.customerId) query = query.eq("customer_id", options.customerId);
    const rows = this.#unwrap(await query) as TicketRow[];
    return rows.map(toTicket);
  }

  async getSupportTicket(id: SupportTicketId): Promise<SupportTicket | null> {
    const { data } = await this.#db
      .from("support_tickets").select(TICKET_SELECT).eq("id", id).maybeSingle();
    return data ? toTicket(data as TicketRow) : null;
  }

  async createSupportTicket(params: CreateTicketParams): Promise<SupportTicket> {
    const stamp = new Date().toISOString();
    const row = this.#unwrap(
      await this.#db.from("support_tickets").insert({
        customer_id: params.customerId,
        refund_request_id: params.refundRequestId ?? null,
        subject: params.subject.trim(),
        status: params.authorType === "customer" ? "open" : "pending_customer",
        priority: params.priority ?? "normal",
        merchant_last_read_at: params.authorType === "merchant" ? stamp : null,
        customer_last_read_at: params.authorType === "customer" ? stamp : null,
      }).select().single(),
    ) as TicketRow;

    const { error } = await this.#db.from("ticket_messages").insert({
      ticket_id: row.id,
      author_type: params.authorType,
      author_name: params.authorName,
      body: params.body.trim(),
    });
    if (error) throw new Error(error.message);

    await this.#log("ticket", row.id, params.authorType, params.authorName, null, row.status, params.subject);

    const ticket = await this.getSupportTicket(asSupportTicketId(row.id));
    if (!ticket) throw new Error("The conversation could not be read back.");
    return ticket;
  }

  async addTicketMessage(
    ticketId: SupportTicketId,
    body: string,
    actorName: string,
    authorType: ActorType = "merchant",
  ): Promise<SupportTicket> {
    const current = await this.getSupportTicket(ticketId);
    if (!current) throw new Error("That conversation does not exist.");
    const stamp = new Date().toISOString();

    const { error } = await this.#db.from("ticket_messages").insert({
      ticket_id: ticketId, author_type: authorType, author_name: actorName, body: body.trim(),
    });
    if (error) throw new Error(error.message);

    // Answering hands the ball to the other side.
    const status: TicketStatus =
      current.status === "resolved" || current.status === "closed"
        ? current.status
        : authorType === "merchant"
          ? "pending_customer"
          : "pending_merchant";

    await this.#db.from("support_tickets").update({
      status,
      updated_at: stamp,
      ...(authorType === "merchant"
        ? { merchant_last_read_at: stamp }
        : { customer_last_read_at: stamp }),
    }).eq("id", ticketId);

    const updated = await this.getSupportTicket(ticketId);
    if (!updated) throw new Error("The conversation could not be read back.");
    return updated;
  }

  async setTicketStatus(
    id: SupportTicketId,
    status: TicketStatus,
    actorName: string,
  ): Promise<SupportTicket> {
    const current = await this.getSupportTicket(id);
    if (!current) throw new Error("That conversation does not exist.");

    const { error } = await this.#db
      .from("support_tickets")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw new Error(error.message);

    await this.#log("ticket", id, "merchant", actorName, current.status, status, null);
    const updated = await this.getSupportTicket(id);
    if (!updated) throw new Error("The conversation could not be read back.");
    return updated;
  }

  async markTicketRead(id: SupportTicketId, side: "merchant" | "customer"): Promise<SupportTicket> {
    const stamp = new Date().toISOString();
    const { error } = await this.#db.from("support_tickets").update(
      side === "merchant" ? { merchant_last_read_at: stamp } : { customer_last_read_at: stamp },
    ).eq("id", id);
    if (error) throw new Error(error.message);

    const updated = await this.getSupportTicket(id);
    if (!updated) throw new Error("The conversation could not be read back.");
    return updated;
  }

  // ── Settings ────────────────────────────────────────────────────────────

  async getSettings(): Promise<Settings> {
    const { data } = await this.#db.from("settings").select("*").limit(1).maybeSingle();
    if (!data) return DEFAULT_SETTINGS;

    const parsed = SettingsSchema.safeParse({
      autoApproveThresholdMinor: minor(data.auto_approve_threshold_minor),
      refundWindowDays: data.refund_window_days,
      requiredReasonCodes: data.required_reason_codes ?? [],
      notifyOnNewRequest: data.notify_on_new_request,
      notifyOnStatusChange: data.notify_on_status_change,
      notifyOnHighValue: data.notify_on_high_value,
      highValueThresholdMinor: minor(data.high_value_threshold_minor),
    });
    // A row that no longer matches the schema is a bug worth seeing, not worth
    // crashing the settings page over.
    if (!parsed.success) {
      console.warn("settings row failed validation, using defaults:", parsed.error.message);
      return DEFAULT_SETTINGS;
    }
    return parsed.data;
  }

  async saveSettings(next: Settings, actorName: string): Promise<Settings> {
    const merchant = await this.getMerchant();
    const { error } = await this.#db.from("settings").upsert({
      merchant_id: merchant.id,
      auto_approve_threshold_minor: next.autoApproveThresholdMinor,
      refund_window_days: next.refundWindowDays,
      required_reason_codes: next.requiredReasonCodes,
      notify_on_new_request: next.notifyOnNewRequest,
      notify_on_status_change: next.notifyOnStatusChange,
      notify_on_high_value: next.notifyOnHighValue,
      high_value_threshold_minor: next.highValueThresholdMinor,
    });
    if (error) throw new Error(error.message);
    await this.#log("settings", merchant.id, "merchant", actorName, null, "updated", "Settings updated");
    return next;
  }
}

export function createSupabaseProvider(url: string, key: string): PaymentProvider {
  return new SupabaseProvider(url, key);
}
